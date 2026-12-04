namespace Loca.API.Interfaces;

public interface IStorageService
{
    Task<string> GenerateUploadUrlAsync(string fileName, string contentType, CancellationToken ct = default);
    Task<string> GenerateDownloadUrlAsync(string key, CancellationToken ct = default);
    Task<(Stream Stream, string? ContentType, long? ContentLength)> GetObjectStreamAsync(string key, CancellationToken ct = default);
    Task<bool> ObjectExistsAsync(string key, CancellationToken ct = default);
    // Розмір об'єкта в байтах або null, якщо об'єкта немає
    Task<long?> GetObjectSizeAsync(string key, CancellationToken ct = default);
    Task<IReadOnlyList<string>> ListObjectKeysAsync(CancellationToken ct = default);
    Task DeleteObjectAsync(string key, CancellationToken ct = default);
}
