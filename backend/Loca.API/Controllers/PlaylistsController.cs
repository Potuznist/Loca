using Loca.API.Data;
using Loca.API.DTOs;
using Loca.API.Models;
using Loca.API.Interfaces;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Loca.API.Controllers
{
    [ApiController]
    [Route("api/playlists")]
    public sealed class PlaylistsController : ControllerBase
    {
        private readonly ApplicationDbContext _db;
        private readonly IStorageService _storageService;

        public PlaylistsController(ApplicationDbContext db, IStorageService storageService)
        {
            _db = db;
            _storageService = storageService;
        }

        [Authorize]
        [HttpPost]
        public async Task<ActionResult<PlaylistResponseDto>> Create([FromBody] CreatePlaylistRequestDto req, CancellationToken ct = default)
        {
            var userIdValue = User.FindFirst("userId")?.Value;
            if (!Guid.TryParse(userIdValue, out var userId))
                return Unauthorized();

            var userExists = await _db.Users.AnyAsync(u => u.Id == userId, ct);
            if (!userExists)
                return Unauthorized();

            if (string.IsNullOrWhiteSpace(req.Name))
                return BadRequest(new { message = "Name is required" });

            var playlist = new Playlist
            {
                Id = Guid.NewGuid(),
                Name = req.Name.Trim(),
                UserId = userId,
            };

            _db.Playlists.Add(playlist);
            await _db.SaveChangesAsync(ct);

            return CreatedAtAction(nameof(GetAllForUser), new { id = playlist.Id }, MapToDto(playlist));
        }

        [Authorize]
        [HttpGet]
        public async Task<ActionResult<IReadOnlyList<PlaylistResponseDto>>> GetAllForUser([FromQuery] Guid? trackId, CancellationToken ct = default)
        {
            var userIdValue = User.FindFirst("userId")?.Value;
            if (!Guid.TryParse(userIdValue, out var userId))
                return Unauthorized();

            var playlists = await _db.Playlists
                .AsNoTracking()
                .Where(p => p.UserId == userId)
                .OrderByDescending(p => p.CreatedAt)
                .ToListAsync(ct);

            var playlistIds = playlists.Select(p => p.Id).ToList();

            // Один запит на всі зв'язки плейлист-трек замість кількох запитів на кожен плейлист
            var links = await _db.PlaylistTracks
                .AsNoTracking()
                .Where(pt => playlistIds.Contains(pt.PlaylistId))
                .OrderBy(pt => pt.AddedAt)
                .Select(pt => new { pt.PlaylistId, pt.TrackId, CoverKey = pt.Track!.CoverImageUrl })
                .ToListAsync(ct);

            var linksByPlaylist = links.ToLookup(l => l.PlaylistId);

            var result = new List<PlaylistResponseDto>();
            foreach (var p in playlists)
            {
                var playlistLinks = linksByPlaylist[p.Id].ToList();
                var coverKeys = playlistLinks
                    .Select(l => l.CoverKey)
                    .Where(key => !string.IsNullOrWhiteSpace(key))
                    .Take(4)
                    .Cast<string>();

                var dto = MapToDto(p);
                dto.CoverImageUrls = await PresignAllAsync(coverKeys, ct);
                dto.TrackCount = playlistLinks.Count;
                if (trackId.HasValue)
                {
                    dto.ContainsTrack = playlistLinks.Any(l => l.TrackId == trackId.Value);
                }
                result.Add(dto);
            }

            return Ok(result);
        }

        [Authorize]
        [HttpGet("{playlistId:guid}")]
        public async Task<ActionResult<PlaylistDetailResponseDto>> GetById(Guid playlistId, CancellationToken ct = default)
        {
            var userIdValue = User.FindFirst("userId")?.Value;
            if (!Guid.TryParse(userIdValue, out var userId))
                return Unauthorized();

            var playlist = await _db.Playlists
                .AsNoTracking()
                .Where(p => p.Id == playlistId && p.UserId == userId)
                .FirstOrDefaultAsync(ct);

            if (playlist is null)
                return NotFound();

            var tracks = await _db.PlaylistTracks
                .AsNoTracking()
                .Where(pt => pt.PlaylistId == playlistId && pt.Track != null)
                .OrderBy(pt => pt.AddedAt)
                .Select(pt => pt.Track!)
                .ToListAsync(ct);

            var trackIds = tracks.Select(t => t.Id).ToList();
            var likedIds = await _db.UserLikedTracks
                .AsNoTracking()
                .Where(x => x.UserId == userId && trackIds.Contains(x.TrackId))
                .Select(x => x.TrackId)
                .ToHashSetAsync(ct);

            var trackDtos = new List<TrackDto>(tracks.Count);
            foreach (var track in tracks)
            {
                trackDtos.Add(new TrackDto
                {
                    Id = track.Id,
                    Title = track.Title,
                    ArtistName = track.ArtistName,
                    Duration = track.Duration,
                    CoverImageUrl = await TryPresignAsync(track.CoverImageUrl, ct) ?? string.Empty,
                    // Без StreamUrl програвач відтворював попередній трек
                    StreamUrl = await TryPresignAsync(track.StorageFileKey, ct),
                    LocationName = track.LocationName,
                    AlbumId = track.AlbumId,
                    IsLiked = likedIds.Contains(track.Id),
                    Legend = track.Legend,
                });
            }

            var coverKeys = tracks
                .Select(t => t.CoverImageUrl)
                .Where(key => !string.IsNullOrWhiteSpace(key))
                .Take(4)
                .Cast<string>();

            var dto = new PlaylistDetailResponseDto
            {
                Id = playlist.Id,
                Name = playlist.Name,
                CreatedAt = playlist.CreatedAt,
                CoverImageUrls = await PresignAllAsync(coverKeys, ct),
                TrackCount = trackDtos.Count,
                Tracks = trackDtos,
            };

            return Ok(dto);
        }

        [Authorize]
        [HttpDelete("{playlistId:guid}")]
        public async Task<IActionResult> Delete(Guid playlistId, CancellationToken ct = default)
        {
            var userIdValue = User.FindFirst("userId")?.Value;
            if (!Guid.TryParse(userIdValue, out var userId))
                return Unauthorized();

            var playlist = await _db.Playlists.FindAsync(new object[] { playlistId }, ct);
            if (playlist is null || playlist.UserId != userId)
                return NotFound();

            _db.Playlists.Remove(playlist);
            await _db.SaveChangesAsync(ct);
            return NoContent();
        }

        private async Task<string?> TryPresignAsync(string? key, CancellationToken ct)
        {
            if (string.IsNullOrWhiteSpace(key))
                return null;

            try
            {
                return await _storageService.GenerateDownloadUrlAsync(key, ct);
            }
            catch
            {
                return null;
            }
        }

        private async Task<List<string>> PresignAllAsync(IEnumerable<string> keys, CancellationToken ct)
        {
            var urls = new List<string>();
            foreach (var key in keys)
            {
                var url = await TryPresignAsync(key, ct);
                if (url is not null)
                    urls.Add(url);
            }
            return urls;
        }

        [Authorize]
        [HttpPost("{playlistId:guid}/tracks/{trackId:guid}")]
        public async Task<IActionResult> AddTrack(Guid playlistId, Guid trackId, CancellationToken ct = default)
        {
            var userIdValue = User.FindFirst("userId")?.Value;
            if (!Guid.TryParse(userIdValue, out var userId))
                return Unauthorized();

            var playlist = await _db.Playlists.FindAsync(new object[] { playlistId }, ct);
            if (playlist is null || playlist.UserId != userId)
                return NotFound();

            var trackExists = await _db.Tracks.AsNoTracking().AnyAsync(t => t.Id == trackId, ct);
            if (!trackExists)
                return NotFound(new { message = "Track not found" });

            var existing = await _db.PlaylistTracks.FindAsync(new object[] { playlistId, trackId }, ct);
            if (existing is not null)
                return Conflict(new { message = "Track already in playlist" });

            _db.PlaylistTracks.Add(new PlaylistTrack
            {
                PlaylistId = playlistId,
                TrackId = trackId,
                AddedAt = DateTime.UtcNow,
            });

            await _db.SaveChangesAsync(ct);
            return Ok();
        }

        [Authorize]
        [HttpDelete("{playlistId:guid}/tracks/{trackId:guid}")]
        public async Task<IActionResult> RemoveTrack(Guid playlistId, Guid trackId, CancellationToken ct = default)
        {
            var userIdValue = User.FindFirst("userId")?.Value;
            if (!Guid.TryParse(userIdValue, out var userId))
                return Unauthorized();

            var playlist = await _db.Playlists.FindAsync(new object[] { playlistId }, ct);
            if (playlist is null || playlist.UserId != userId)
                return NotFound();

            var link = await _db.PlaylistTracks.FindAsync(new object[] { playlistId, trackId }, ct);
            if (link is null)
                return NotFound();

            _db.PlaylistTracks.Remove(link);
            await _db.SaveChangesAsync(ct);
            return NoContent();
        }

        private static PlaylistResponseDto MapToDto(Playlist p)
        {
            return new PlaylistResponseDto
            {
                Id = p.Id,
                Name = p.Name,
                CreatedAt = p.CreatedAt,
            };
        }
    }
}
