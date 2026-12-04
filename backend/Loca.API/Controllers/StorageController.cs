using Loca.API.Data;
using Loca.API.DTOs;
using Loca.API.Interfaces;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Loca.API.Controllers;

[ApiController]
[Route("api/storage")]
[Authorize]
public sealed class StorageController : ControllerBase
{
    private readonly IStorageService _storageService;
    private readonly ApplicationDbContext _db;

    public StorageController(IStorageService storageService, ApplicationDbContext db)
    {
        _storageService = storageService;
        _db = db;
    }

    [HttpPost("upload-url")]
    public async Task<ActionResult<UploadUrlResponseDto>> GenerateUploadUrl(
        [FromQuery] string fileName,
        [FromQuery] string contentType,
        CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(fileName))
        {
            return BadRequest(new { message = "fileName is required." });
        }

        if (string.IsNullOrWhiteSpace(contentType))
        {
            return BadRequest(new { message = "contentType is required." });
        }

        var allowedTypes = new[]
        {
            "audio/mpeg", "audio/wav", "audio/x-wav",
            "audio/x-m4a", "audio/mp4", "audio/aac",
            "audio/flac", "audio/ogg", "audio/webm",
            // Обкладинки треків
            "image/jpeg", "image/png", "image/webp",
        };

        if (!allowedTypes.Contains(contentType, StringComparer.OrdinalIgnoreCase))
        {
            return BadRequest(new { message = $"Unsupported content type. Allowed: {string.Join(", ", allowedTypes)}." });
        }

        var uploadUrl = await _storageService.GenerateUploadUrlAsync(fileName, contentType, ct);
        var uri = new Uri(uploadUrl);
        var pathSegments = uri.AbsolutePath.Split('/', StringSplitOptions.RemoveEmptyEntries);
        // AbsolutePath екранований (кирилиця, пробіли) — повертаємо справжній ключ об'єкта
        var key = Uri.UnescapeDataString(pathSegments.Length switch
        {
            0 => string.Empty,
            1 => pathSegments[0],
            _ => string.Join('/', pathSegments[1..]),
        });

        return Ok(new UploadUrlResponseDto
        {
            UploadUrl = uploadUrl,
            Key = key,
        });
    }

    [HttpGet("download-url")]
    public async Task<ActionResult<DownloadUrlResponseDto>> GenerateDownloadUrl(
        [FromQuery] string key,
        CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(key))
        {
            return BadRequest(new { message = "key is required." });
        }

        // Посилання видаємо лише на файли, що належать каталогу (треки й обкладинки), а не на довільні об'єкти бакета
        var isCatalogObject =
            await _db.Tracks.AsNoTracking().AnyAsync(t => t.StorageFileKey == key || t.CoverImageUrl == key, ct) ||
            await _db.Albums.AsNoTracking().AnyAsync(a => a.CoverImageUrl == key, ct);
        if (!isCatalogObject)
        {
            return NotFound(new { message = "Object not found." });
        }

        var exists = await _storageService.ObjectExistsAsync(key, ct);
        if (!exists)
        {
            return NotFound(new { message = "Object not found." });
        }

        var downloadUrl = await _storageService.GenerateDownloadUrlAsync(key, ct);
        return Ok(new DownloadUrlResponseDto { DownloadUrl = downloadUrl });
    }

    // {**key} дозволяє ключі зі слешами, наприклад tracks/abc_song.mp3
    [HttpDelete("{**key}")]
    public async Task<IActionResult> DeleteObject(
        [FromRoute] string key,
        CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(key))
            return BadRequest(new { message = "key is required." });

        if (!Guid.TryParse(User.FindFirst("userId")?.Value, out var userId))
            return Unauthorized();

        key = Uri.UnescapeDataString(key);

        // Видаляти можна лише файли, завантажені користувачами через upload-url
        if (!key.StartsWith("tracks/", StringComparison.Ordinal) || key.Contains("..", StringComparison.Ordinal))
            return BadRequest(new { message = "key is invalid." });

        // Об'єкт, прив'язаний до треку, може видалити лише власник треку
        var linkedToForeignTrack = await _db.Tracks.AsNoTracking()
            .AnyAsync(t => (t.StorageFileKey == key || t.CoverImageUrl == key) && t.OwnerId != userId, ct);
        if (linkedToForeignTrack)
            return Forbid();

        // Обкладинку альбому може видалити лише той, кому належать усі треки альбому
        var albumIds = await _db.Albums.AsNoTracking()
            .Where(a => a.CoverImageUrl == key)
            .Select(a => a.Id)
            .ToListAsync(ct);
        foreach (var albumId in albumIds)
        {
            var hasTracks = await _db.Tracks.AsNoTracking().AnyAsync(t => t.AlbumId == albumId, ct);
            var hasForeignTracks = await _db.Tracks.AsNoTracking().AnyAsync(t => t.AlbumId == albumId && t.OwnerId != userId, ct);
            if (!hasTracks || hasForeignTracks)
                return Forbid();
        }

        await _storageService.DeleteObjectAsync(key, ct);
        return NoContent();
    }
}

