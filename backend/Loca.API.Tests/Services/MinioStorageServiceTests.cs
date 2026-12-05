using Amazon.S3;
using Amazon.S3.Model;
using FluentAssertions;
using Loca.API.Services;
using Microsoft.Extensions.Configuration;
using Moq;

namespace Loca.API.Tests.Services;

public sealed class MinioStorageServiceTests
{
    private readonly Mock<IAmazonS3> _mockS3;
    private readonly IConfiguration _configuration;

    public MinioStorageServiceTests()
    {
        _mockS3 = new Mock<IAmazonS3>();
        _mockS3.Setup(x => x.GetPreSignedURL(It.IsAny<GetPreSignedUrlRequest>()))
            .Returns<GetPreSignedUrlRequest>(r =>
                $"http://localhost:9000/{r.BucketName}/{r.Key}?X-Amz-Signature=test");

        var configValues = new Dictionary<string, string?>
        {
            ["MinIO:BucketName"] = "test-bucket",
            ["MinIO:UploadUrlTtlMinutes"] = "15",
            ["MinIO:DownloadUrlTtlMinutes"] = "60",
        };

        _configuration = new ConfigurationBuilder()
            .AddInMemoryCollection(configValues)
            .Build();
    }

    [Fact]
    public void Constructor_ShouldThrow_WhenBucketNameMissing()
    {
        var emptyConfig = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>())
            .Build();

        var action = () => new MinioStorageService(_mockS3.Object, emptyConfig);

        action.Should().Throw<InvalidOperationException>()
            .WithMessage("*BucketName*");
    }

    [Fact]
    public void Constructor_ShouldUseDefaultTtl_WhenNotConfigured()
    {
        var minimalConfig = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["MinIO:BucketName"] = "test-bucket",
            })
            .Build();

        var action = () => new MinioStorageService(_mockS3.Object, minimalConfig);

        action.Should().NotThrow();
    }

    [Fact]
    public async Task GenerateUploadUrlAsync_ShouldReturnUrlContainingKey()
    {
        var service = CreateService();

        var url = await service.GenerateUploadUrlAsync("track.mp3", "audio/mpeg");

        url.Should().NotBeNull();
        url.Should().Contain("test-bucket");
        url.Should().Contain("tracks/");
        url.Should().Contain("track.mp3");
    }

    [Fact]
    public async Task GenerateUploadUrlAsync_ShouldSanitizeFileName()
    {
        var service = CreateService();

        var url = await service.GenerateUploadUrlAsync("my track (1).mp3", "audio/mpeg");

        url.Should().Contain("my_track__1_.mp3");
    }

    [Fact]
    public async Task GenerateDownloadUrlAsync_ShouldReturnUrlForKey()
    {
        var service = CreateService();
        var key = "tracks/some-guid_track.mp3";

        var url = await service.GenerateDownloadUrlAsync(key);

        url.Should().NotBeNull();
        url.Should().Contain(key);
    }

    [Fact]
    public async Task ObjectExistsAsync_ShouldReturnTrue_WhenObjectFound()
    {
        _mockS3.Setup(x => x.GetObjectMetadataAsync(
                It.IsAny<GetObjectMetadataRequest>(),
                It.IsAny<CancellationToken>()))
            .ReturnsAsync(new GetObjectMetadataResponse());

        var service = CreateService();

        var result = await service.ObjectExistsAsync("tracks/existing.mp3");

        result.Should().BeTrue();
    }

    [Fact]
    public async Task ObjectExistsAsync_ShouldReturnFalse_WhenNotFound()
    {
        _mockS3.Setup(x => x.GetObjectMetadataAsync(
                It.IsAny<GetObjectMetadataRequest>(),
                It.IsAny<CancellationToken>()))
            .ThrowsAsync(new AmazonS3Exception("Not Found")
            {
                StatusCode = System.Net.HttpStatusCode.NotFound,
            });

        var service = CreateService();

        var result = await service.ObjectExistsAsync("tracks/missing.mp3");

        result.Should().BeFalse();
    }

    [Fact]
    public async Task DeleteObjectAsync_ShouldCallS3Delete()
    {
        _mockS3.Setup(x => x.DeleteObjectAsync(
                It.IsAny<DeleteObjectRequest>(),
                It.IsAny<CancellationToken>()))
            .ReturnsAsync(new DeleteObjectResponse());

        var service = CreateService();

        await service.DeleteObjectAsync("tracks/to-delete.mp3");

        _mockS3.Verify(x => x.DeleteObjectAsync(
            It.Is<DeleteObjectRequest>(r => r.Key == "tracks/to-delete.mp3"),
            It.IsAny<CancellationToken>()),
            Times.Once);
    }

    [Theory]
    [InlineData("localhost:9000", null, Protocol.HTTP)]
    [InlineData("localhost:9000", "true", Protocol.HTTPS)]
    [InlineData("https://minio.example.com", null, Protocol.HTTPS)]
    [InlineData("http://minio.example.com", "false", Protocol.HTTP)]
    public async Task GenerateDownloadUrlAsync_ShouldUseConfiguredScheme(string endpoint, string? useSsl, Protocol expected)
    {
        var config = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["MinIO:BucketName"] = "test-bucket",
                ["MinIO:Endpoint"] = endpoint,
                ["MinIO:UseSsl"] = useSsl,
            })
            .Build();
        GetPreSignedUrlRequest? captured = null;
        _mockS3.Setup(x => x.GetPreSignedURL(It.IsAny<GetPreSignedUrlRequest>()))
            .Callback<GetPreSignedUrlRequest>(r => captured = r)
            .Returns("signed");

        await new MinioStorageService(_mockS3.Object, config).GenerateDownloadUrlAsync("tracks/a.mp3");

        captured!.Protocol.Should().Be(expected);
    }

    [Theory]
    [InlineData("localhost:9000", null, "localhost:9000", false)]
    [InlineData("https://minio.example.com/", null, "minio.example.com", true)]
    [InlineData("http://minio:9000", "true", "minio:9000", true)]
    public void MinioEndpoint_ShouldParseHostAndScheme(string endpoint, string? useSsl, string expectedHost, bool expectedSsl)
    {
        var config = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["MinIO:Endpoint"] = endpoint,
                ["MinIO:UseSsl"] = useSsl,
            })
            .Build();

        MinioEndpoint.Read(config).Should().Be((expectedHost, expectedSsl));
    }

    private MinioStorageService CreateService() => new(_mockS3.Object, _configuration);

    [Fact]
    public async Task PresignedUrls_ShouldBeSignedByPresignClient_WithPublicEndpointScheme()
    {
        // У Docker бекенд ходить на minio:9000 по http, а браузер — на публічну адресу по https
        var config = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["MinIO:BucketName"] = "test-bucket",
                ["MinIO:Endpoint"] = "minio:9000",
                ["MinIO:PublicEndpoint"] = "https://media.example.com",
            })
            .Build();
        var presign = new Mock<IAmazonS3>();
        GetPreSignedUrlRequest? captured = null;
        presign.Setup(x => x.GetPreSignedURL(It.IsAny<GetPreSignedUrlRequest>()))
            .Callback<GetPreSignedUrlRequest>(r => captured = r)
            .Returns("https://media.example.com/test-bucket/tracks/a.mp3?sig");
        var service = new MinioStorageService(_mockS3.Object, presign.Object, config);

        var download = await service.GenerateDownloadUrlAsync("tracks/a.mp3");
        var upload = await service.GenerateUploadUrlAsync("a.mp3", "audio/mpeg");

        download.Should().StartWith("https://media.example.com/");
        upload.Should().StartWith("https://media.example.com/");
        captured!.Protocol.Should().Be(Protocol.HTTPS);
        _mockS3.Verify(x => x.GetPreSignedURL(It.IsAny<GetPreSignedUrlRequest>()), Times.Never);
    }

    [Theory]
    [InlineData(null, "minio:9000", false)]
    [InlineData("localhost:9000", "localhost:9000", false)]
    [InlineData("https://media.example.com/", "media.example.com", true)]
    public void MinioEndpoint_ReadPublic_ShouldFallBackToEndpoint(string? publicEndpoint, string expectedHost, bool expectedSsl)
    {
        var config = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["MinIO:Endpoint"] = "minio:9000",
                ["MinIO:PublicEndpoint"] = publicEndpoint,
            })
            .Build();

        var (host, useSsl) = MinioEndpoint.ReadPublic(config);

        host.Should().Be(expectedHost);
        useSsl.Should().Be(expectedSsl);
    }
}
