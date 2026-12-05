using Loca.API.Data;
using Loca.API.Extensions;
using Loca.API.DTOs;
using Loca.API.Interfaces;
using Loca.API.Models;
using Loca.API.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Loca.API.Controllers;

[ApiController]
[Route("api/tracks")]
public sealed class TracksController : ControllerBase
{
    private readonly ApplicationDbContext _db;
    private readonly IStorageService _storageService;
    private const long DefaultMaxAudioBytes = 50L * 1024 * 1024;
    private const long DefaultMaxImageBytes = 5L * 1024 * 1024;

    private readonly IWebHostEnvironment _env;
    private readonly ITrackSyncService _syncService;
    private readonly long _maxAudioBytes;
    private readonly long _maxImageBytes;

    public TracksController(
        ApplicationDbContext db,
        IStorageService storageService,
        IWebHostEnvironment env,
        IConfiguration configuration,
        ITrackSyncService syncService)
    {
        _db = db;
        _storageService = storageService;
        _env = env;
        _syncService = syncService;
        _maxAudioBytes = ReadLimit(configuration, "MinIO:MaxAudioBytes", DefaultMaxAudioBytes);
        _maxImageBytes = ReadLimit(configuration, "MinIO:MaxImageBytes", DefaultMaxImageBytes);
    }

    private static long ReadLimit(IConfiguration configuration, string key, long fallback) =>
        long.TryParse(configuration[key], out var value) && value > 0 ? value : fallback;

    [HttpGet("nearby")]
    public async Task<ActionResult<IReadOnlyList<TrackResponseDto>>> GetNearby(
        [FromQuery] string? locationName,
        [FromQuery] string? q,
        CancellationToken ct = default)
    {
        var query = _db.Tracks.AsNoTracking();

        if (!string.IsNullOrWhiteSpace(locationName))
        {
            var trimmed = locationName.Trim();
            query = query.Where(t => t.LocationName == trimmed);
        }

        if (!string.IsNullOrWhiteSpace(q))
        {
            var term = q.Trim().ToLower();
            query = query.Where(t =>
                t.Title.ToLower().Contains(term) ||
                t.ArtistName.ToLower().Contains(term));
        }

        var tracks = await query
            .OrderByDescending(t => t.CreatedAt)
            .ToListAsync(ct);

        HashSet<Guid>? likedIds = null;
        var requestingUserId = User.GetUserId();
        if (requestingUserId.HasValue)
        {
            likedIds = await LoadLikedTrackIdsAsync(requestingUserId.Value, ct);
        }

        var dtos = new List<TrackResponseDto>();
        foreach (var track in tracks)
        {
            dtos.Add(await MapToDtoAsync(track, ct, likedIds?.Contains(track.Id) ?? false));
        }

        return Ok(dtos);
    }

    [Authorize]
    [HttpGet("feed")]
    public async Task<ActionResult<TrackFeedResponseDto>> GetFeed(
        [FromQuery] int limit = 10,
        [FromQuery] int skip = 0,
        CancellationToken ct = default)
    {
        var userId = User.GetUserId();
        if (userId is null)
            return Unauthorized();

        if (limit <= 0) limit = 10;
        if (limit > 50) limit = 50;
        if (skip < 0) skip = 0;

        var city = await _db.Users.AsNoTracking()
            .Where(u => u.Id == userId)
            .Select(u => u.City)
            .FirstOrDefaultAsync(ct);

        var query = _db.Tracks.AsNoTracking();

        if (!string.IsNullOrWhiteSpace(city))
        {
            var normalized = city.Trim().ToLower();
            query = query.Where(t => t.LocationName.ToLower() == normalized);
        }

        var total = await query.CountAsync(ct);

        var page = await query
            .OrderByDescending(t => t.CreatedAt)
            .Skip(skip)
            .Take(limit)
            .ToListAsync(ct);

        var likedIds = await LoadLikedTrackIdsAsync(userId.Value, ct);

        var dtos = new List<TrackResponseDto>(page.Count);
        foreach (var track in page)
            dtos.Add(await MapToDtoAsync(track, ct, likedIds.Contains(track.Id)));

        return Ok(new TrackFeedResponseDto
        {
            Tracks = dtos,
            City = city,
            HasMore = skip + page.Count < total,
        });
    }

    [HttpGet("legends/featured")]
    public async Task<ActionResult<IReadOnlyList<TrackResponseDto>>> GetFeaturedLegends(CancellationToken ct = default)
    {
        var tracks = await _db.Tracks
            .AsNoTracking()
            .Where(t => t.Legend != null && t.Legend != "")
            .OrderByDescending(t => t.CreatedAt)
            .Take(10)
            .ToListAsync(ct);

        var dtos = new List<TrackResponseDto>();
        foreach (var track in tracks)
        {
            dtos.Add(await MapToDtoAsync(track, ct, isLiked: false));
        }

        return Ok(dtos);
    }

    [Authorize]
    [HttpGet("liked")]
    public async Task<ActionResult<LikedTracksResponseDto>> GetLiked(CancellationToken ct = default)
    {
        if (User.GetUserId() is not { } userId)
            return Unauthorized();

        var tracks = await _db.UserLikedTracks
            .AsNoTracking()
            .Where(ult => ult.UserId == userId)
            .OrderByDescending(ult => ult.Track!.CreatedAt)
            .Select(ult => ult.Track!)
            .ToListAsync(ct);

        var dtos = new List<TrackResponseDto>();
        foreach (var track in tracks)
        {
            dtos.Add(await MapToDtoAsync(track, ct, isLiked: true));
        }

        return Ok(new LikedTracksResponseDto
        {
            Tracks = dtos,
            TotalDurationSeconds = tracks.Sum(track => track.Duration),
        });
    }

    [Authorize]
    [HttpGet("mine")]
    public async Task<ActionResult<IReadOnlyList<TrackResponseDto>>> GetMine(CancellationToken ct = default)
    {
        var userId = User.GetUserId();
        if (userId is null)
            return Unauthorized();

        var tracks = await _db.Tracks
            .AsNoTracking()
            .Where(t => t.OwnerId == userId)
            .OrderByDescending(t => t.CreatedAt)
            .ToListAsync(ct);

        var likedIds = await LoadLikedTrackIdsAsync(userId.Value, ct);
        var dtos = new List<TrackResponseDto>(tracks.Count);
        foreach (var track in tracks)
        {
            dtos.Add(await MapToDtoAsync(track, ct, likedIds.Contains(track.Id)));
        }

        return Ok(dtos);
    }

    [HttpGet("{id:guid}")]
    public async Task<ActionResult<TrackResponseDto>> GetById(Guid id, CancellationToken ct = default)
    {
        var track = await _db.Tracks
            .AsNoTracking()
            .FirstOrDefaultAsync(t => t.Id == id, ct);

        if (track is null)
            return NotFound();

        HashSet<Guid>? likedIds = null;
        var requestingUserId = User.GetUserId();
        if (requestingUserId.HasValue)
        {
            likedIds = await LoadLikedTrackIdsAsync(requestingUserId.Value, ct);
        }

        return Ok(await MapToDtoAsync(track, ct, likedIds?.Contains(track.Id) ?? false));
    }

    [HttpGet("random")]
    public async Task<ActionResult<TrackResponseDto>> GetRandom(CancellationToken ct = default)
    {
        var track = await _db.Tracks
            .AsNoTracking()
            .OrderBy(_ => EF.Functions.Random())
            .FirstOrDefaultAsync(ct);

        if (track is null)
        {
            return NotFound();
        }

        HashSet<Guid>? likedIds = null;
        var requestingUserId = User.GetUserId();
        if (requestingUserId.HasValue)
        {
            likedIds = await LoadLikedTrackIdsAsync(requestingUserId.Value, ct);
        }

        return Ok(await MapToDtoAsync(track, ct, likedIds?.Contains(track.Id) ?? false));
    }

    [Authorize]
    [HttpPost]
    public async Task<ActionResult<TrackResponseDto>> Create(
        [FromBody] CreateTrackRequestDto request,
        CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(request.Title) || string.IsNullOrWhiteSpace(request.ArtistName))
            return BadRequest(new { message = "Title and ArtistName are required." });

        if (string.IsNullOrWhiteSpace(request.StorageFileKey))
            return BadRequest(new { message = "StorageFileKey is required." });

        if (request.Duration <= 0)
            return BadRequest(new { message = "Duration must be positive." });

        // Дозволяємо лише ключі, видані через /api/storage/upload-url
        if (!StorageKeys.IsUserUpload(request.StorageFileKey))
            return BadRequest(new { message = "StorageFileKey is invalid." });

        if (!string.IsNullOrWhiteSpace(request.CoverImageUrl) && !StorageKeys.IsUserUpload(request.CoverImageUrl))
            return BadRequest(new { message = "CoverImageUrl is invalid." });

        if (request.Legend is { Length: > 2000 })
            return BadRequest(new { message = "Legend must be at most 2000 characters." });

        if (await _db.Tracks.AnyAsync(t => t.StorageFileKey == request.StorageFileKey, ct))
            return Conflict(new { message = "Track for this file already exists." });

        var album = await _db.Albums.AsNoTracking().FirstOrDefaultAsync(a => a.Id == request.AlbumId, ct);
        if (album is null)
            return BadRequest(new { message = "Album not found." });

        // Presigned PUT не обмежує розмір — перевіряємо вже завантажений файл
        var audioError = await ValidateUploadedSizeAsync(request.StorageFileKey, _maxAudioBytes, "Audio file", ct);
        if (audioError is not null)
            return BadRequest(new { message = audioError });

        if (!string.IsNullOrWhiteSpace(request.CoverImageUrl))
        {
            var coverError = await ValidateUploadedSizeAsync(request.CoverImageUrl, _maxImageBytes, "Cover image", ct);
            if (coverError is not null)
                return BadRequest(new { message = coverError });
        }

        var track = new Track
        {
            Title = request.Title.Trim(),
            ArtistName = request.ArtistName.Trim(),
            StorageFileKey = request.StorageFileKey,
            AlbumId = request.AlbumId,
            Duration = request.Duration,
            LocationName = request.LocationName?.Trim() ?? string.Empty,
            CoverImageUrl = request.CoverImageUrl,
            AlbumName = album.Title,
            OwnerId = User.GetUserId(),
            Legend = string.IsNullOrWhiteSpace(request.Legend) ? null : request.Legend.Trim(),
        };

        _db.Tracks.Add(track);
        await _db.SaveChangesAsync(ct);

        return CreatedAtAction(nameof(GetById), new { id = track.Id }, await MapToDtoAsync(track, ct, isLiked: false));
    }

    [Authorize]
    [HttpPost("sync")]
    public async Task<ActionResult<TrackSyncResponseDto>> SyncFromStorage(CancellationToken ct = default)
    {
        // Службовий імпорт усього бакета — лише для локальної розробки
        if (!_env.IsDevelopment())
            return NotFound();

        return Ok(await _syncService.SyncAsync(ct));
    }

    [Authorize]
    [HttpDelete("{id:guid}")]
    public async Task<IActionResult> Delete(Guid id, CancellationToken ct = default)
    {
        var userId = User.GetUserId();
        if (userId is null)
            return Unauthorized();

        var track = await _db.Tracks.FirstOrDefaultAsync(t => t.Id == id, ct);
        if (track is null)
            return NotFound();

        // Видаляти трек може лише його власник
        if (track.OwnerId != userId)
            return Forbid();

        _db.Tracks.Remove(track);

        // Альбом без жодного треку більше не потрібен
        string? albumCoverKey = null;
        var albumIsEmpty = !await _db.Tracks.AnyAsync(t => t.AlbumId == track.AlbumId && t.Id != track.Id, ct);
        if (albumIsEmpty)
        {
            var album = await _db.Albums.FirstOrDefaultAsync(a => a.Id == track.AlbumId, ct);
            if (album is not null)
            {
                albumCoverKey = album.CoverImageUrl;
                _db.Albums.Remove(album);
            }
        }

        await _db.SaveChangesAsync(ct);

        // Прибираємо файли зі сховища, якщо на них більше ніхто не посилається
        await TryDeleteOrphanObjectAsync(track.StorageFileKey, ct);
        await TryDeleteOrphanObjectAsync(track.CoverImageUrl, ct);
        if (albumCoverKey != track.CoverImageUrl)
            await TryDeleteOrphanObjectAsync(albumCoverKey, ct);

        return NoContent();
    }

    // Повертає текст помилки, якщо файл не завантажено або він завеликий; завеликий файл видаляє
    private async Task<string?> ValidateUploadedSizeAsync(string key, long maxBytes, string label, CancellationToken ct)
    {
        var size = await _storageService.GetObjectSizeAsync(key, ct);
        if (size is null)
            return $"{label} was not uploaded.";

        if (size.Value <= maxBytes)
            return null;

        // Не видаляємо файл, якщо на нього вже посилається інший запис
        await TryDeleteOrphanObjectAsync(key, ct);
        return $"{label} exceeds the maximum size of {maxBytes / (1024 * 1024)} MB.";
    }

    private async Task TryDeleteOrphanObjectAsync(string? key, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(key) || !StorageKeys.IsUserUpload(key))
            return;

        var stillUsed = await _db.Tracks.AnyAsync(t => t.StorageFileKey == key || t.CoverImageUrl == key, ct)
                        || await _db.Albums.AnyAsync(a => a.CoverImageUrl == key, ct);
        if (stillUsed)
            return;

        try
        {
            await _storageService.DeleteObjectAsync(key, ct);
        }
        catch
        {
            // Сховище недоступне — запис у БД уже видалено, файл лишиться сиротою
        }
    }

    [Authorize]
    [HttpPost("{id:guid}/like")]
    public async Task<ActionResult<TrackLikeToggleResponseDto>> ToggleLike([FromRoute] Guid id, CancellationToken ct = default)
    {
        if (User.GetUserId() is not { } userId)
            return Unauthorized();

        var trackExists = await _db.Tracks.AsNoTracking().AnyAsync(t => t.Id == id, ct);
        if (!trackExists)
            return NotFound();

        var link = await _db.UserLikedTracks.FindAsync(new object[] { userId, id }, ct);
        if (link is not null)
        {
            _db.UserLikedTracks.Remove(link);
            try
            {
                await _db.SaveChangesAsync(ct);
            }
            catch (DbUpdateConcurrencyException)
            {
                // Паралельний запит уже прибрав лайк — результат той самий
            }
            return Ok(new TrackLikeToggleResponseDto { IsLiked = false });
        }

        _db.UserLikedTracks.Add(new UserLikedTrack
        {
            UserId = userId,
            TrackId = id,
        });
        try
        {
            await _db.SaveChangesAsync(ct);
        }
        catch (DbUpdateException ex) when (ex.IsUniqueViolation())
        {
            // Подвійний клік: паралельний запит уже поставив лайк — не віддаємо 500
        }
        return Ok(new TrackLikeToggleResponseDto { IsLiked = true });
    }

    private async Task<TrackResponseDto> MapToDtoAsync(Track track, CancellationToken ct, bool isLiked = false)
    {
        string? streamUrl = null;
        string? coverImageUrl = null;

        if (!string.IsNullOrWhiteSpace(track.StorageFileKey))
        {
            try
            {
                streamUrl = await _storageService.GenerateDownloadUrlAsync(track.StorageFileKey, ct);
            }
            catch
            {
                streamUrl = null;
            }
        }

        if (!string.IsNullOrWhiteSpace(track.CoverImageUrl))
        {
            try
            {
                coverImageUrl = await _storageService.GenerateDownloadUrlAsync(track.CoverImageUrl, ct);
            }
            catch
            {
                coverImageUrl = null;
            }
        }

        return new TrackResponseDto
        {
            Id = track.Id,
            Title = track.Title,
            ArtistName = track.ArtistName,
            CoverImageUrl = coverImageUrl,
            Duration = track.Duration,
            LocationName = track.LocationName,
            AlbumId = track.AlbumId,
            StreamUrl = streamUrl,
            IsLiked = isLiked,
            Legend = track.Legend,
        };
    }

    private async Task<HashSet<Guid>> LoadLikedTrackIdsAsync(Guid userId, CancellationToken ct) =>
        await _db.UserLikedTracks.AsNoTracking()
            .Where(x => x.UserId == userId)
            .Select(x => x.TrackId)
            .ToHashSetAsync(ct);
}
