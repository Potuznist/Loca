namespace Loca.API.Interfaces;

public sealed record AudioMetadata(string? Title, string? Artist, string? Album, int DurationSeconds);

public interface IAudioMetadataReader
{
    // Ніколи не кидає винятків, окрім скасування: для нечитабельного файлу повертає порожні метадані
    Task<AudioMetadata> ReadAsync(string audioKey, CancellationToken ct = default);
}
