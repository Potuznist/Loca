using Loca.API.Data;
using Loca.API.DTOs;
using Loca.API.Interfaces;
using Loca.API.Models;
using Microsoft.EntityFrameworkCore;

namespace Loca.API.Services;

// Імпортує в каталог mp3-файли, які вже лежать у бакеті, і доповнює метадані наявних треків.
// Службовий інструмент для локальної розробки (endpoint доступний лише в Development).
public sealed class TrackSyncService : ITrackSyncService
{
    private const string SyncLocationName = "Synced";

    private readonly ApplicationDbContext _db;
    private readonly IStorageService _storageService;
    private readonly IAudioMetadataReader _metadataReader;

    public TrackSyncService(ApplicationDbContext db, IStorageService storageService, IAudioMetadataReader metadataReader)
    {
        _db = db;
        _storageService = storageService;
        _metadataReader = metadataReader;
    }

    public async Task<TrackSyncResponseDto> SyncAsync(CancellationToken ct = default)
    {
        var objectKeys = await _storageService.ListObjectKeysAsync(ct);
        var audioKeys = objectKeys
            .Where(IsMp3File)
            .OrderBy(key => key, StringComparer.OrdinalIgnoreCase)
            .ToList();

        var existingTracks = await _db.Tracks
            .Include(track => track.Album)
            .Where(track => audioKeys.Contains(track.StorageFileKey))
            .ToListAsync(ct);
        var existingTracksByKey = existingTracks.ToDictionary(track => track.StorageFileKey, StringComparer.OrdinalIgnoreCase);
        var imageKeysByBaseName = BuildImageLookup(objectKeys);
        // Альбоми, знайдені або створені під час цього імпорту (ще не збережені в БД)
        var albumCache = new Dictionary<(string Title, string Artist), Album>();

        // Пісні, які вже є в каталозі (напр. повторно засіяні під іншим ключем), не імпортуємо вдруге
        var knownSongs = (await _db.Tracks.AsNoTracking()
                .Select(t => new { t.Title, t.ArtistName })
                .ToListAsync(ct))
            .Select(t => SongKey(t.Title, t.ArtistName))
            .ToHashSet(StringComparer.OrdinalIgnoreCase);

        var createdTracks = new List<TrackSyncResultDto>();
        var updatedTrackCount = 0;

        foreach (var audioKey in audioKeys)
        {
            var baseName = Path.GetFileNameWithoutExtension(audioKey);
            var coverImageKey = imageKeysByBaseName.TryGetValue(baseName, out var imageKey) ? imageKey : null;

            if (existingTracksByKey.TryGetValue(audioKey, out var existingTrack))
            {
                var needsAlbum = IsUnknownAlbum(existingTrack.Album?.Title);
                var needsMetadata =
                    string.IsNullOrWhiteSpace(existingTrack.ArtistName) ||
                    string.IsNullOrWhiteSpace(existingTrack.Title) ||
                    needsAlbum ||
                    existingTrack.Duration <= 0;
                var needsCover = string.IsNullOrWhiteSpace(existingTrack.CoverImageUrl) && !string.IsNullOrWhiteSpace(coverImageKey);

                if (!needsMetadata && !needsCover)
                    continue;

                if (needsCover)
                    existingTrack.CoverImageUrl = coverImageKey;

                if (needsMetadata)
                {
                    // Файл завантажується лише один раз для всіх тегів
                    var meta = await _metadataReader.ReadAsync(audioKey, ct);

                    if (string.IsNullOrWhiteSpace(existingTrack.ArtistName))
                        existingTrack.ArtistName = meta.Artist ?? "Unknown Artist";

                    if (string.IsNullOrWhiteSpace(existingTrack.Title))
                        existingTrack.Title = meta.Title ?? ParseTitleFromFilename(baseName);

                    if (needsAlbum)
                    {
                        var resolvedAlbumName = ResolveAlbumName(meta.Album, existingTrack.ArtistName, coverImageKey);
                        // Через навігацію, а не AlbumId: Album уже завантажено, і EF має бачити саме нове значення
                        existingTrack.Album = await GetOrCreateAlbumAsync(resolvedAlbumName, existingTrack.ArtistName, existingTrack.CoverImageUrl, albumCache, ct);
                    }

                    if (existingTrack.Duration <= 0)
                        existingTrack.Duration = meta.DurationSeconds;
                }

                updatedTrackCount++;
                continue;
            }

            var metadata = await _metadataReader.ReadAsync(audioKey, ct);
            var artistName = metadata.Artist ?? "Unknown Artist";
            var title = metadata.Title ?? ParseTitleFromFilename(baseName);

            if (!knownSongs.Add(SongKey(title, artistName)))
                continue;

            var albumName = ResolveAlbumName(metadata.Album, artistName, coverImageKey);
            var trackAlbum = await GetOrCreateAlbumAsync(albumName, artistName, coverImageKey, albumCache, ct);

            var track = new Track
            {
                Id = Guid.NewGuid(),
                Title = title,
                ArtistName = artistName,
                StorageFileKey = audioKey,
                CoverImageUrl = coverImageKey,
                Duration = metadata.DurationSeconds,
                LocationName = SyncLocationName,
                AlbumId = trackAlbum.Id,
                // Імпортовані треки нікому не належать, щоб імпорт не давав права їх видаляти
                OwnerId = null,
            };

            _db.Tracks.Add(track);
            createdTracks.Add(new TrackSyncResultDto
            {
                Id = track.Id,
                Title = track.Title,
                ArtistName = track.ArtistName,
                StorageFileKey = track.StorageFileKey,
                CoverImageUrl = track.CoverImageUrl,
                AlbumId = track.AlbumId,
            });
        }

        if (createdTracks.Count > 0 || updatedTrackCount > 0)
        {
            await _db.SaveChangesAsync(ct);
        }

        var response = new TrackSyncResponseDto
        {
            AudioFilesScanned = audioKeys.Count,
            NewTracksCreated = createdTracks.Count,
            ExistingTracksUpdated = updatedTrackCount,
            ExistingTracksSkipped = audioKeys.Count - createdTracks.Count - updatedTrackCount,
            Tracks = createdTracks,
        };

        return response;
    }

    // Трек належить альбому з тією ж назвою й артистом — так само, як у сід-даних (BucketInitializer)
    private async Task<Album> GetOrCreateAlbumAsync(
        string title,
        string artistName,
        string? coverImageKey,
        Dictionary<(string Title, string Artist), Album> cache,
        CancellationToken ct)
    {
        if (cache.TryGetValue((title, artistName), out var cached))
            return cached;

        var album = await _db.Albums.FirstOrDefaultAsync(a => a.Title == title && a.ArtistName == artistName, ct);
        if (album is null)
        {
            album = new Album
            {
                Id = Guid.NewGuid(),
                Title = title,
                ArtistName = artistName,
                CoverImageUrl = coverImageKey,
            };
            _db.Albums.Add(album);
        }

        cache[(title, artistName)] = album;
        return album;
    }

    private static Dictionary<string, string> BuildImageLookup(IEnumerable<string> keys)
    {
        var imageExtensions = new HashSet<string>(StringComparer.OrdinalIgnoreCase)
        {
            ".jpg",
            ".jpeg",
            ".png",
            ".webp",
            ".gif",
            ".bmp",
            ".avif",
        };

        return keys
            .Where(key => imageExtensions.Contains(Path.GetExtension(key)))
            .GroupBy(key => Path.GetFileNameWithoutExtension(key), StringComparer.OrdinalIgnoreCase)
            .ToDictionary(group => group.Key, group => group.OrderBy(key => key, StringComparer.OrdinalIgnoreCase).First(), StringComparer.OrdinalIgnoreCase);
    }

    private static string SongKey(string title, string artistName) =>
        $"{title.Trim()}{artistName.Trim()}";

    private static bool IsMp3File(string key)
        => string.Equals(Path.GetExtension(key), ".mp3", StringComparison.OrdinalIgnoreCase);

    private static bool IsUnknownAlbum(string? title) =>
        string.IsNullOrWhiteSpace(title) || string.Equals(title, "Unknown Album", StringComparison.OrdinalIgnoreCase);

    private static string ResolveAlbumName(string? extractedAlbumName, string? artistName, string? coverImageKey)
    {
        if (!string.IsNullOrWhiteSpace(extractedAlbumName))
            return extractedAlbumName.Trim();

        if (!string.IsNullOrWhiteSpace(coverImageKey))
        {
            var coverImageBaseName = Path.GetFileNameWithoutExtension(coverImageKey);
            if (!string.IsNullOrWhiteSpace(coverImageBaseName))
                return coverImageBaseName.Trim();
        }

        var artistLabel = string.IsNullOrWhiteSpace(artistName) ? "Unknown" : artistName.Trim();
        return $"Unknown Album - {artistLabel}";
    }

    private static string ParseTitleFromFilename(string baseName)
    {
        if (string.IsNullOrWhiteSpace(baseName))
            return "Unknown Title";

        // Try to parse "Artist - Title" format
        const string separator = " - ";
        var separatorIndex = baseName.IndexOf(separator, StringComparison.OrdinalIgnoreCase);
        
        if (separatorIndex > 0)
        {
            var title = baseName.Substring(separatorIndex + separator.Length).Trim();
            if (!string.IsNullOrWhiteSpace(title))
                return title;
        }

        // Fallback to the entire base filename
        return baseName.Trim();
    }
}
