using Amazon.Runtime;
using Amazon.S3;

namespace Loca.API.Services;

// Адреса MinIO та схема (http/https), спільні для S3-клієнта і presigned-посилань
public static class MinioEndpoint
{
    /// <summary>Ключ DI для клієнта, яким підписуються посилання для браузера.</summary>
    public const string PresignClientKey = "minio-presign";

    // MinIO:Endpoint може бути "host:port" або повним URL; https у ньому або MinIO:UseSsl=true вмикають TLS
    public static (string HostAndPort, bool UseSsl) Read(IConfiguration configuration) =>
        Parse(configuration["MinIO:Endpoint"] ?? "localhost:9000", configuration);

    /// <summary>
    /// Адреса, яку бачить браузер (MinIO:PublicEndpoint). У Docker бекенд ходить на minio:9000,
    /// а посилання мають вести на публічний хост. Без налаштування — та сама, що й MinIO:Endpoint.
    /// </summary>
    public static (string HostAndPort, bool UseSsl) ReadPublic(IConfiguration configuration)
    {
        var publicEndpoint = configuration["MinIO:PublicEndpoint"];
        return string.IsNullOrWhiteSpace(publicEndpoint) ? Read(configuration) : Parse(publicEndpoint, configuration);
    }

    /// <summary>S3-клієнт для MinIO за вказаною адресою (path-style, контрольні суми лише за потреби).</summary>
    public static IAmazonS3 CreateClient(IConfiguration configuration, (string HostAndPort, bool UseSsl) endpoint)
    {
        var s3Config = new AmazonS3Config
        {
            UseHttp = !endpoint.UseSsl,
            ServiceURL = $"{(endpoint.UseSsl ? "https" : "http")}://{endpoint.HostAndPort}",
            ForcePathStyle = true,
            RequestChecksumCalculation = RequestChecksumCalculation.WHEN_REQUIRED,
            ResponseChecksumValidation = ResponseChecksumValidation.WHEN_REQUIRED,
        };
        return new AmazonS3Client(configuration["MinIO:AccessKey"], configuration["MinIO:SecretKey"], s3Config);
    }

    private static (string HostAndPort, bool UseSsl) Parse(string rawEndpoint, IConfiguration configuration)
    {
        var endpoint = rawEndpoint.Trim();
        var useSsl = bool.TryParse(configuration["MinIO:UseSsl"], out var flag) && flag;

        if (endpoint.StartsWith("https://", StringComparison.OrdinalIgnoreCase))
        {
            useSsl = true;
            endpoint = endpoint["https://".Length..];
        }
        else if (endpoint.StartsWith("http://", StringComparison.OrdinalIgnoreCase))
        {
            endpoint = endpoint["http://".Length..];
        }

        return (endpoint.TrimEnd('/'), useSsl);
    }
}
