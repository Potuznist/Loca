using Amazon.S3;
using Amazon.S3.Model;
using Microsoft.Extensions.Diagnostics.HealthChecks;

namespace Loca.API.Services;

/// <summary>
/// Перевіряє, що MinIO відповідає і бакет доступний: просимо один ключ із бакета.
/// Ніколи не кидає винятків — недоступність сховища повертаємо як Unhealthy.
/// </summary>
public sealed class MinioHealthCheck : IHealthCheck
{
    private static readonly TimeSpan Timeout = TimeSpan.FromSeconds(3);

    private readonly IAmazonS3 _s3Client;
    private readonly string _bucketName;

    public MinioHealthCheck(IAmazonS3 s3Client, IConfiguration configuration)
    {
        _s3Client = s3Client;
        _bucketName = configuration["MinIO:BucketName"] ?? "loca-audio-files";
    }

    public async Task<HealthCheckResult> CheckHealthAsync(HealthCheckContext context, CancellationToken cancellationToken = default)
    {
        using var timeout = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
        timeout.CancelAfter(Timeout);

        try
        {
            await _s3Client.ListObjectsV2Async(
                new ListObjectsV2Request { BucketName = _bucketName, MaxKeys = 1 },
                timeout.Token);
            return HealthCheckResult.Healthy($"Bucket '{_bucketName}' is reachable.");
        }
        catch (OperationCanceledException) when (!cancellationToken.IsCancellationRequested)
        {
            return HealthCheckResult.Unhealthy($"MinIO did not respond within {Timeout.TotalSeconds:0} s.");
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            return HealthCheckResult.Unhealthy($"Bucket '{_bucketName}' is not reachable: {ex.Message}", ex);
        }
    }
}
