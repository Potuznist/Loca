using Loca.API.DTOs;
using Loca.API.Interfaces;
using Loca.API.Models;

namespace Loca.API.Services;

public sealed class TrackDtoMapper : ITrackDtoMapper
{
    private readonly IStorageService _storageService;
    private readonly ILogger<TrackDtoMapper> _logger;

    public TrackDtoMapper(IStorageService storageService, ILogger<TrackDtoMapper> logger)
    {
        _storageService = storageService;
        _logger = logger;
    }

    public async Task<TrackResponseDto> MapAsync(Track track, bool isLiked, CancellationToken ct = default) =>
        new()
        {
            Id = track.Id,
            Title = track.Title,
            ArtistName = track.ArtistName,
            CoverImageUrl = await TryPresignAsync(track.CoverImageUrl, ct),
            Duration = track.Duration,
            LocationName = track.LocationName,
            AlbumId = track.AlbumId,
            StreamUrl = await TryPresignAsync(track.StorageFileKey, ct),
            IsLiked = isLiked,
            Legend = track.Legend,
        };

    public async Task<string?> TryPresignAsync(string? key, CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(key))
            return null;

        try
        {
            return await _storageService.GenerateDownloadUrlAsync(key, ct);
        }
        catch (OperationCanceledException)
        {
            throw;
        }
        catch (Exception ex)
        {
            // Без посилання відповідь усе одно корисна — повертаємо null, але не мовчки
            _logger.LogWarning(ex, "Не вдалося згенерувати посилання для об'єкта {Key}", key);
            return null;
        }
    }

    public async Task<List<string>> PresignAllAsync(IEnumerable<string?> keys, CancellationToken ct = default)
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
}
