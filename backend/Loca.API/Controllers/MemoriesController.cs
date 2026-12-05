using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Loca.API.Data;
using Loca.API.Extensions;
using Loca.API.DTOs;
using Loca.API.Interfaces;
using Loca.API.Models;

namespace Loca.API.Controllers;

[ApiController]
[Route("api")]
public sealed class MemoriesController : ControllerBase
{
    private readonly ApplicationDbContext _db;
    private readonly ITrackDtoMapper _mapper;

    public MemoriesController(ApplicationDbContext db, ITrackDtoMapper mapper)
    {
        _db = db;
        _mapper = mapper;
    }

    [HttpPost("tracks/{trackId:guid}/memories")]
    [Authorize]
    public async Task<IActionResult> CreateMemory(
        [FromRoute] Guid trackId,
        [FromBody] CreateMemoryRequestDto req,
        CancellationToken ct = default)
    {
        if (User.GetUserId() is not { } userId)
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

        var trackExists = await _db.Tracks.AnyAsync(t => t.Id == trackId, ct);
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
        await _db.SaveChangesAsync(ct);

        var dto = await ToResponseDtoAsync(memory, ct);
        return CreatedAtAction(nameof(GetRandomMemoryForTrack), new { trackId }, dto);
    }

    [HttpGet("tracks/{trackId:guid}/memories/random")]
    public async Task<IActionResult> GetRandomMemoryForTrack([FromRoute] Guid trackId, CancellationToken ct = default)
    {
        var memory = await _db.Memories
            .AsNoTracking()
            .Where(m => m.TrackId == trackId)
            .OrderBy(_ => EF.Functions.Random())
            .FirstOrDefaultAsync(ct);

        if (memory == null)
        {
            return NoContent();
        }

        return Ok(await ToResponseDtoAsync(memory, ct));
    }

    [HttpGet("tracks/{trackId:guid}/memories/mine")]
    [Authorize]
    public async Task<IActionResult> GetMyMemoryForTrack([FromRoute] Guid trackId, CancellationToken ct = default)
    {
        if (User.GetUserId() is not { } userId)
        {
            return Unauthorized();
        }

        var memory = await _db.Memories
            .AsNoTracking()
            .Where(m => m.TrackId == trackId && m.UserId == userId)
            .OrderByDescending(m => m.CreatedAt)
            .FirstOrDefaultAsync(ct);
        if (memory == null) return NoContent();

        return Ok(await ToResponseDtoAsync(memory, ct));
    }

    [HttpGet("memories/carousel")]
    public async Task<IActionResult> GetCarousel([FromQuery] int limit = 20, CancellationToken ct = default)
    {
        if (limit <= 0) limit = 20;
        if (limit > 50) limit = 50;

        // Випадкові треки зі спогадами обирає БД — не тягнемо всю таблицю спогадів
        var trackIds = await _db.Memories
            .AsNoTracking()
            .Select(m => m.TrackId)
            .Distinct()
            .OrderBy(_ => EF.Functions.Random())
            .Take(limit)
            .ToListAsync(ct);

        if (trackIds.Count == 0)
        {
            return Ok(new List<MemoryCarouselItemDto>());
        }

        // Спогади лише обраних треків, разом з треками та авторами (один запит замість N+1)
        var memories = await _db.Memories
            .AsNoTracking()
            .Include(m => m.Track)
            .Include(m => m.User)
            .Where(m => trackIds.Contains(m.TrackId) && m.Track != null)
            .ToListAsync(ct);

        // По одному випадковому спогаду на трек, у випадковому порядку треків
        var picked = memories
            .GroupBy(m => m.TrackId)
            .OrderBy(g => trackIds.IndexOf(g.Key))
            .Select(g => g.ElementAt(Random.Shared.Next(g.Count())))
            .ToList();

        return Ok(await ToCarouselItemsAsync(picked, ct));
    }

    [HttpGet("memories/mine")]
    [Authorize]
    public async Task<IActionResult> GetAllMyMemories(CancellationToken ct = default)
    {
        if (User.GetUserId() is not { } userId)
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

        return Ok(await ToCarouselItemsAsync(memories, ct));
    }

    [HttpGet("tracks/{trackId:guid}/memories")]
    public async Task<IActionResult> GetAllMemoriesForTrack([FromRoute] Guid trackId, CancellationToken ct = default)
    {
        var memories = await _db.Memories
            .AsNoTracking()
            .Where(m => m.TrackId == trackId)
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
            .ToListAsync(ct);

        return Ok(memories);
    }

    private async Task<MemoryResponseDto> ToResponseDtoAsync(Memory memory, CancellationToken ct)
    {
        var username = await _db.Users
            .Where(u => u.Id == memory.UserId)
            .Select(u => u.Username)
            .FirstOrDefaultAsync(ct) ?? string.Empty;

        return new MemoryResponseDto
        {
            Id = memory.Id,
            TrackId = memory.TrackId,
            UserId = memory.UserId,
            Username = username,
            Content = memory.Content,
            CreatedAt = memory.CreatedAt,
        };
    }

    // Очікує спогади із завантаженими Track та User
    private async Task<List<MemoryCarouselItemDto>> ToCarouselItemsAsync(IReadOnlyCollection<Memory> memories, CancellationToken ct)
    {
        var result = new List<MemoryCarouselItemDto>(memories.Count);
        foreach (var memory in memories)
        {
            result.Add(new MemoryCarouselItemDto
            {
                TrackId = memory.TrackId,
                Title = memory.Track!.Title,
                ArtistName = memory.Track.ArtistName,
                CoverImageUrl = await _mapper.TryPresignAsync(memory.Track.CoverImageUrl, ct),
                Username = memory.User?.Username ?? string.Empty,
                MemoryId = memory.Id,
                MemoryContent = memory.Content,
                CreatedAt = memory.CreatedAt,
            });
        }

        return result;
    }
}
