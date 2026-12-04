using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Loca.API.Data;
using Loca.API.DTOs;
using Loca.API.Interfaces;
using Loca.API.Models;

namespace Loca.API.Controllers;

[ApiController]
[Route("api")]
public class MemoriesController : ControllerBase
{
    private readonly ApplicationDbContext _db;
    private readonly IStorageService _storageService;

    public MemoriesController(ApplicationDbContext db, IStorageService storageService)
    {
        _db = db;
        _storageService = storageService;
    }

    [HttpPost("tracks/{trackId:guid}/memories")]
    [Authorize]
    public async Task<IActionResult> CreateMemory([FromRoute] Guid trackId, [FromBody] CreateMemoryRequestDto req)
    {
        var userIdClaim = HttpContext.User.FindFirst("userId")?.Value;
        if (string.IsNullOrEmpty(userIdClaim) || !Guid.TryParse(userIdClaim, out var userId))
        {
            return Unauthorized();
        }

        if (string.IsNullOrWhiteSpace(req.Content))
        {
            return BadRequest(new { message = "Content is required." });
        }

        if (req.Content.Length > 2000)
        {
            return BadRequest(new { message = "Content must be at most 2000 characters." });
        }

        var trackExists = await _db.Tracks.AnyAsync(t => t.Id == trackId);
        if (!trackExists)
        {
            return NotFound();
        }

        var memory = new Memory
        {
            Id = Guid.NewGuid(),
            TrackId = trackId,
            UserId = userId,
            Content = req.Content.Trim(),
            CreatedAt = DateTime.UtcNow,
        };

        _db.Memories.Add(memory);
        await _db.SaveChangesAsync();

        var username = await _db.Users.Where(u => u.Id == userId).Select(u => u.Username).FirstOrDefaultAsync() ?? string.Empty;

        var dto = new MemoryResponseDto
        {
            Id = memory.Id,
            TrackId = memory.TrackId,
            UserId = memory.UserId,
            Username = username,
            Content = memory.Content,
            CreatedAt = memory.CreatedAt,
        };

        return CreatedAtAction(nameof(GetRandomMemoryForTrack), new { trackId = trackId }, dto);
    }

    [HttpGet("tracks/{trackId:guid}/memories/random")]
    public async Task<IActionResult> GetRandomMemoryForTrack([FromRoute] Guid trackId)
    {
        var query = _db.Memories.Where(m => m.TrackId == trackId);
        var count = await query.CountAsync();
        if (count == 0)
        {
            return NoContent();
        }

        var idx = new Random().Next(count);
        var memory = await query.Skip(idx).FirstOrDefaultAsync();

        if (memory == null)
        {
            return NoContent();
        }

        var username = await _db.Users.Where(u => u.Id == memory.UserId).Select(u => u.Username).FirstOrDefaultAsync() ?? string.Empty;

        var dto = new MemoryResponseDto
        {
            Id = memory.Id,
            TrackId = memory.TrackId,
            UserId = memory.UserId,
            Username = username,
            Content = memory.Content,
            CreatedAt = memory.CreatedAt,
        };

        return Ok(dto);
    }

    [HttpGet("tracks/{trackId:guid}/memories/mine")]
    [Authorize]
    public async Task<IActionResult> GetMyMemoryForTrack([FromRoute] Guid trackId)
    {
        var userIdClaim = HttpContext.User.FindFirst("userId")?.Value;
        if (string.IsNullOrEmpty(userIdClaim) || !Guid.TryParse(userIdClaim, out var userId))
        {
            return Unauthorized();
        }

        var memory = await _db.Memories
            .Where(m => m.TrackId == trackId && m.UserId == userId)
            .OrderByDescending(m => m.CreatedAt)
            .FirstOrDefaultAsync();
        if (memory == null) return NoContent();

        var username = await _db.Users.Where(u => u.Id == memory.UserId).Select(u => u.Username).FirstOrDefaultAsync() ?? string.Empty;

        var dto = new MemoryResponseDto
        {
            Id = memory.Id,
            TrackId = memory.TrackId,
            UserId = memory.UserId,
            Username = username,
            Content = memory.Content,
            CreatedAt = memory.CreatedAt,
        };

        return Ok(dto);
    }

    [HttpGet("memories/carousel")]
    public async Task<IActionResult> GetCarousel([FromQuery] int limit = 20, CancellationToken ct = default)
    {
        if (limit <= 0) limit = 20;
        if (limit > 50) limit = 50;

        // Один запит замість N+1: беремо всі спогади разом з треками та авторами
        var memories = await _db.Memories
            .AsNoTracking()
            .Include(m => m.Track)
            .Include(m => m.User)
            .Where(m => m.Track != null)
            .ToListAsync(ct);

        if (memories.Count == 0)
        {
            return Ok(new List<MemoryCarouselItemDto>());
        }

        var rng = new Random();
        var picked = memories
            .GroupBy(m => m.TrackId)
            .OrderBy(_ => rng.Next())
            .Take(limit)
            .Select(g => g.ElementAt(rng.Next(g.Count())))
            .ToList();

        var result = new List<MemoryCarouselItemDto>(picked.Count);
        foreach (var memory in picked)
        {
            result.Add(new MemoryCarouselItemDto
            {
                TrackId = memory.TrackId,
                Title = memory.Track!.Title,
                ArtistName = memory.Track.ArtistName,
                CoverImageUrl = await ResolveCoverImageUrlAsync(memory.Track.CoverImageUrl, ct),
                Username = memory.User?.Username ?? string.Empty,
                MemoryId = memory.Id,
                MemoryContent = memory.Content,
                CreatedAt = memory.CreatedAt,
            });
        }

        return Ok(result);
    }

    [HttpGet("memories/mine")]
    [Authorize]
    public async Task<IActionResult> GetAllMyMemories(CancellationToken ct = default)
    {
        var userIdClaim = HttpContext.User.FindFirst("userId")?.Value;
        if (string.IsNullOrEmpty(userIdClaim) || !Guid.TryParse(userIdClaim, out var userId))
        {
            return Unauthorized();
        }

        var memories = await _db.Memories
            .AsNoTracking()
            .Include(m => m.Track)
            .Include(m => m.User)
            .Where(m => m.UserId == userId && m.Track != null)
            .OrderByDescending(m => m.CreatedAt)
            .ToListAsync(ct);

        var result = new List<MemoryCarouselItemDto>(memories.Count);
        foreach (var memory in memories)
        {
            result.Add(new MemoryCarouselItemDto
            {
                TrackId = memory.TrackId,
                Title = memory.Track!.Title,
                ArtistName = memory.Track.ArtistName,
                CoverImageUrl = await ResolveCoverImageUrlAsync(memory.Track.CoverImageUrl, ct),
                Username = memory.User?.Username ?? string.Empty,
                MemoryId = memory.Id,
                MemoryContent = memory.Content,
                CreatedAt = memory.CreatedAt,
            });
        }

        return Ok(result);
    }

    private async Task<string?> ResolveCoverImageUrlAsync(string? coverImageUrl, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(coverImageUrl))
        {
            return null;
        }

        try
        {
            return await _storageService.GenerateDownloadUrlAsync(coverImageUrl, ct);
        }
        catch
        {
            return null;
        }
    }

    [HttpGet("tracks/{trackId:guid}/memories")]
    public async Task<IActionResult> GetAllMemoriesForTrack([FromRoute] Guid trackId)
    {
        var memories = await _db.Memories
            .Where(m => m.TrackId == trackId)
            .Include(m => m.User)
            .OrderByDescending(m => m.CreatedAt)
            .Select(m => new MemoryResponseDto
            {
                Id = m.Id,
                TrackId = m.TrackId,
                UserId = m.UserId,
                Username = m.User != null ? m.User.Username ?? string.Empty : string.Empty,
                Content = m.Content,
                CreatedAt = m.CreatedAt,
            })
            .ToListAsync();

        return Ok(memories);
    }
}

public class CreateMemoryRequestDto
{
    public string? Content { get; set; }
}
