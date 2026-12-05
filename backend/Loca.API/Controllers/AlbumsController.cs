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
[Route("api/albums")]
public sealed class AlbumsController : ControllerBase
{
    private readonly ApplicationDbContext _db;
    private readonly IStorageService _storageService;
    private readonly ITrackDtoMapper _mapper;

    public AlbumsController(ApplicationDbContext db, IStorageService storageService, ITrackDtoMapper mapper)
    {
        _db = db;
        _storageService = storageService;
        _mapper = mapper;
    }

    [HttpGet]
    public async Task<ActionResult<IReadOnlyList<AlbumResponseDto>>> GetAll(CancellationToken ct = default)
    {
        // Агрегати рахує БД; альбоми без треків не показуємо
        var albums = await _db.Albums
            .AsNoTracking()
            .Where(a => a.Tracks.Any())
            .Select(a => new
            {
                a.Id,
                a.Title,
                a.ArtistName,
                a.CoverImageUrl,
                TrackCount = a.Tracks.Count(),
                TotalDurationSeconds = a.Tracks.Sum(t => t.Duration),
                LatestTrackAt = a.Tracks.Max(t => t.CreatedAt),
                TrackCoverKey = a.Tracks
                    .Where(t => t.CoverImageUrl != null && t.CoverImageUrl != "")
                    .OrderByDescending(t => t.CreatedAt)
                    .Select(t => t.CoverImageUrl)
                    .FirstOrDefault(),
            })
            .OrderByDescending(a => a.LatestTrackAt)
            .ToListAsync(ct);

        var results = new List<AlbumResponseDto>(albums.Count);
        foreach (var album in albums)
        {
            results.Add(new AlbumResponseDto
            {
                Id = album.Id,
                Title = album.Title,
                ArtistName = album.ArtistName,
                CoverImageUrl = await _mapper.TryPresignAsync(CoverKey(album.CoverImageUrl, album.TrackCoverKey), ct),
                CreatedAt = album.LatestTrackAt,
                TrackCount = album.TrackCount,
                TotalDurationSeconds = album.TotalDurationSeconds,
            });
        }

        return Ok(results);
    }

    // Створює запис альбому; повернутий Id використовується як AlbumId при створенні треку (POST /api/tracks)
    [Authorize]
    [HttpPost]
    public async Task<ActionResult<AlbumResponseDto>> Create(
        [FromBody] CreateAlbumRequestDto request,
        CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(request.Title) || string.IsNullOrWhiteSpace(request.ArtistName))
            return BadRequest(new { message = "Title and ArtistName are required." });

        var title = request.Title.Trim();
        var artistName = request.ArtistName.Trim();

        // Обкладинка — лише файл, завантажений через upload-url; інакше через альбом можна було б
        // отримати посилання на довільний об'єкт бакета (download-url видає URL на обкладинки альбомів)
        var coverKey = string.IsNullOrWhiteSpace(request.CoverImageUrl) ? null : request.CoverImageUrl.Trim();
        if (coverKey is not null)
        {
            if (!StorageKeys.IsUserUpload(coverKey))
                return BadRequest(new { message = "CoverImageUrl is invalid." });

            if (!await _storageService.ObjectExistsAsync(coverKey, ct))
                return BadRequest(new { message = "Cover image was not uploaded." });
        }

        var album = await _db.Albums.FirstOrDefaultAsync(a => a.Title == title && a.ArtistName == artistName, ct);
        var created = album is null;
        if (album is null)
        {
            album = new Album
            {
                Id = Guid.NewGuid(),
                Title = title,
                ArtistName = artistName,
                CoverImageUrl = coverKey,
                ReleaseDate = DateTime.UtcNow,
            };
            _db.Albums.Add(album);
            await _db.SaveChangesAsync(ct);
        }
        else if (string.IsNullOrWhiteSpace(album.CoverImageUrl) && coverKey is not null)
        {
            // Альбом без обкладинки отримує обкладинку першого треку, який її має
            album.CoverImageUrl = coverKey;
            await _db.SaveChangesAsync(ct);
        }

        var dto = new AlbumResponseDto
        {
            Id = album.Id,
            Title = album.Title,
            ArtistName = album.ArtistName,
            CoverImageUrl = album.CoverImageUrl,
            CreatedAt = album.ReleaseDate,
        };

        return created ? StatusCode(StatusCodes.Status201Created, dto) : Ok(dto);
    }

    [HttpGet("{id:guid}/tracks")]
    public async Task<ActionResult<AlbumWithTracksResponseDto>> GetAlbumTracks(Guid id, CancellationToken ct = default)
    {
        var album = await _db.Albums.AsNoTracking().FirstOrDefaultAsync(a => a.Id == id, ct);
        if (album is null)
            return NotFound();

        var tracks = await _db.Tracks
            .AsNoTracking()
            .Where(t => t.AlbumId == id)
            .OrderByDescending(t => t.CreatedAt)
            .ToListAsync(ct);

        var likedIds = new HashSet<Guid>();
        // HttpContext може бути null (наприклад, у юніт-тестах без ControllerContext)
        if (User.GetUserId() is { } uid)
        {
            var trackIds = tracks.Select(t => t.Id).ToList();
            likedIds = await _db.UserLikedTracks.AsNoTracking()
                .Where(x => x.UserId == uid && trackIds.Contains(x.TrackId))
                .Select(x => x.TrackId)
                .ToHashSetAsync(ct);
        }

        var dtos = new List<TrackResponseDto>(tracks.Count);
        foreach (var track in tracks)
            dtos.Add(await _mapper.MapAsync(track, likedIds.Contains(track.Id), ct));

        var trackCoverKey = tracks.FirstOrDefault(t => !string.IsNullOrWhiteSpace(t.CoverImageUrl))?.CoverImageUrl;

        return Ok(new AlbumWithTracksResponseDto
        {
            Id = album.Id,
            Title = album.Title,
            ArtistName = album.ArtistName,
            CoverImageUrl = await _mapper.TryPresignAsync(CoverKey(album.CoverImageUrl, trackCoverKey), ct),
            CreatedAt = tracks.FirstOrDefault()?.CreatedAt ?? album.ReleaseDate,
            TotalDurationSeconds = tracks.Sum(t => t.Duration),
            Tracks = dtos,
        });
    }

    [HttpGet("map-data")]
    public async Task<ActionResult<IReadOnlyList<ArtistMapEntryDto>>> GetMapData(CancellationToken ct = default)
    {
        // Завантажуємо всі треки з непорожньою локацією разом із назвою їхнього альбому
        var tracks = await _db.Tracks
            .AsNoTracking()
            .Where(t => t.LocationName != null && t.LocationName != "")
            .OrderByDescending(t => t.CreatedAt)
            .Select(t => new
            {
                t.ArtistName,
                t.LocationName,
                t.AlbumId,
                AlbumTitle = t.Album != null ? t.Album.Title : null,
                t.CoverImageUrl,
            })
            .ToListAsync(ct);

        var artistGroups = tracks.GroupBy(t => t.ArtistName, StringComparer.OrdinalIgnoreCase);
        var result = new List<ArtistMapEntryDto>();

        foreach (var artistGroup in artistGroups)
        {
            // Найпоширеніше місто для цього артиста
            var locationName = artistGroup
                .GroupBy(t => t.LocationName)
                .OrderByDescending(g => g.Count())
                .Select(g => g.Key)
                .First();

            var albums = new List<AlbumMapDto>();
            foreach (var albumGroup in artistGroup.GroupBy(t => t.AlbumId))
            {
                var coverSource = albumGroup
                    .FirstOrDefault(t => !string.IsNullOrWhiteSpace(t.CoverImageUrl))?.CoverImageUrl;

                albums.Add(new AlbumMapDto
                {
                    Id            = albumGroup.Key,
                    Title         = albumGroup.First().AlbumTitle ?? "Unknown Album",
                    CoverImageUrl = await _mapper.TryPresignAsync(coverSource, ct),
                    TrackCount    = albumGroup.Count(),
                });
            }

            result.Add(new ArtistMapEntryDto
            {
                ArtistName   = artistGroup.Key,
                LocationName = locationName,
                TrackCount   = artistGroup.Count(),
                Albums       = albums,
            });
        }

        return Ok(result);
    }

    // Власна обкладинка альбому має пріоритет над обкладинкою треку
    private static string? CoverKey(string? albumCoverKey, string? trackCoverKey) =>
        string.IsNullOrWhiteSpace(albumCoverKey) ? trackCoverKey : albumCoverKey;
}
