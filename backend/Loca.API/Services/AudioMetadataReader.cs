using Loca.API.Interfaces;

namespace Loca.API.Services;

// Читає ID3-теги та тривалість аудіофайлу зі сховища (TagLib#)
public sealed class AudioMetadataReader : IAudioMetadataReader
{
    private readonly IStorageService _storageService;
    private readonly ILogger<AudioMetadataReader> _logger;

    public AudioMetadataReader(IStorageService storageService, ILogger<AudioMetadataReader> logger)
    {
        _storageService = storageService;
        _logger = logger;
    }

    // Завантажує аудіофайл один раз і читає всі ID3-теги
    public async Task<AudioMetadata> ReadAsync(string audioKey, CancellationToken ct = default)
    {
        var empty = new AudioMetadata(null, null, null, 0);
        try
        {
            var (stream, _, _) = await _storageService.GetObjectStreamAsync(audioKey, ct);
            if (stream == null || !stream.CanRead)
                return empty;

            await using (stream)
            {
                using var memoryStream = new MemoryStream();
                await stream.CopyToAsync(memoryStream, ct);
                memoryStream.Position = 0;

                using var file = TagLib.File.Create(new StreamFileAbstraction(Path.GetFileName(audioKey), memoryStream));
                var tag = file?.Tag;

                string? artist = null;
                if (!string.IsNullOrWhiteSpace(tag?.FirstPerformer))
                {
                    artist = tag.FirstPerformer.Trim();
                }
                else if (tag?.Performers is { Length: > 0 })
                {
                    var joined = string.Join(", ", tag.Performers.Where(p => !string.IsNullOrWhiteSpace(p)).Select(p => p.Trim()));
                    artist = string.IsNullOrWhiteSpace(joined) ? null : joined;
                }

                var title = string.IsNullOrWhiteSpace(tag?.Title) ? null : tag.Title.Trim();
                var album = string.IsNullOrWhiteSpace(tag?.Album) ? null : tag.Album.Trim();
                var duration = file?.Properties is null
                    ? 0
                    : Math.Max(0, (int)Math.Round(file.Properties.Duration.TotalSeconds, MidpointRounding.AwayFromZero));

                return new AudioMetadata(title, artist, album, duration);
            }
        }
        catch (OperationCanceledException)
        {
            throw;
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "Не вдалося прочитати метадані {AudioKey}", audioKey);
            return empty;
        }
    }

    private sealed class StreamFileAbstraction : TagLib.File.IFileAbstraction
    {
        private readonly Stream _stream;

        public StreamFileAbstraction(string name, Stream stream)
        {
            Name = name;
            _stream = stream;
        }

        public string Name { get; }

        public Stream ReadStream => _stream;

        public Stream WriteStream => _stream;

        public void CloseStream(Stream stream)
        {
            // Потік належить викликачу — не закриваємо
        }
    }
}
