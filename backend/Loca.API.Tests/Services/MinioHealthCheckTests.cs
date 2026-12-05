using Amazon.S3;
using Amazon.S3.Model;
using FluentAssertions;
using Loca.API.Services;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Diagnostics.HealthChecks;
using Moq;

namespace Loca.API.Tests.Services;

public class MinioHealthCheckTests
{
    private static IConfiguration Config() => new ConfigurationBuilder()
        .AddInMemoryCollection(new Dictionary<string, string?> { ["MinIO:BucketName"] = "test-bucket" })
        .Build();

    private static HealthCheckContext Context(IHealthCheck check) => new()
    {
        Registration = new HealthCheckRegistration("minio", check, HealthStatus.Unhealthy, null),
    };

    [Fact]
    public async Task CheckHealthAsync_ReturnsHealthy_WhenBucketIsReachable()
    {
        var s3 = new Mock<IAmazonS3>();
        s3.Setup(x => x.ListObjectsV2Async(
                It.Is<ListObjectsV2Request>(r => r.BucketName == "test-bucket" && r.MaxKeys == 1),
                It.IsAny<CancellationToken>()))
            .ReturnsAsync(new ListObjectsV2Response());
        var check = new MinioHealthCheck(s3.Object, Config());

        var result = await check.CheckHealthAsync(Context(check));

        result.Status.Should().Be(HealthStatus.Healthy);
    }

    [Fact]
    public async Task CheckHealthAsync_ReturnsUnhealthy_WhenMinioFails()
    {
        var s3 = new Mock<IAmazonS3>();
        s3.Setup(x => x.ListObjectsV2Async(It.IsAny<ListObjectsV2Request>(), It.IsAny<CancellationToken>()))
            .ThrowsAsync(new AmazonS3Exception("connection refused"));
        var check = new MinioHealthCheck(s3.Object, Config());

        var result = await check.CheckHealthAsync(Context(check));

        result.Status.Should().Be(HealthStatus.Unhealthy);
        result.Description.Should().Contain("test-bucket").And.Contain("connection refused");
    }

    [Fact]
    public async Task CheckHealthAsync_ReturnsUnhealthy_WhenMinioTimesOut()
    {
        var s3 = new Mock<IAmazonS3>();
        s3.Setup(x => x.ListObjectsV2Async(It.IsAny<ListObjectsV2Request>(), It.IsAny<CancellationToken>()))
            .Returns<ListObjectsV2Request, CancellationToken>(async (_, ct) =>
            {
                await Task.Delay(Timeout.Infinite, ct);
                return new ListObjectsV2Response();
            });
        var check = new MinioHealthCheck(s3.Object, Config());

        var result = await check.CheckHealthAsync(Context(check));

        result.Status.Should().Be(HealthStatus.Unhealthy);
        result.Description.Should().Contain("did not respond");
    }
}
