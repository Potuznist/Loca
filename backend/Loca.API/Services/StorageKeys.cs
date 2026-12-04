namespace Loca.API.Services;

// Правила для ключів об'єктів у MinIO, спільні для всіх контролерів
public static class StorageKeys
{
    // Префікс ключів, які видає /api/storage/upload-url
    public const string UploadPrefix = "tracks/";

    // Ключ завантажено користувачем через upload-url і він не виходить за межі префікса
    public static bool IsUserUpload(string? key) =>
        !string.IsNullOrWhiteSpace(key) &&
        key.StartsWith(UploadPrefix, StringComparison.Ordinal) &&
        !key.Contains("..", StringComparison.Ordinal);
}
