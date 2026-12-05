namespace Loca.API.Services;

// Адреса MinIO та схема (http/https), спільні для S3-клієнта і presigned-посилань
public static class MinioEndpoint
{
    // MinIO:Endpoint може бути "host:port" або повним URL; https у ньому або MinIO:UseSsl=true вмикають TLS
    public static (string HostAndPort, bool UseSsl) Read(IConfiguration configuration)
    {
        var endpoint = (configuration["MinIO:Endpoint"] ?? "localhost:9000").Trim();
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
