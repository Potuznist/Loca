using FluentAssertions;
using Loca.API.Interfaces;
using Loca.API.Services;
using Microsoft.Extensions.Logging.Abstractions;
using Moq;

namespace Loca.API.Tests.Services;

public sealed class AudioMetadataReaderTests
{
    private readonly Mock<IStorageService> _storage = new();

    [Fact]
    public async Task ReadAsync_ShouldReturnEmpty_WhenStorageFails()
    {
        _storage.Setup(s => s.GetObjectStreamAsync(It.IsAny<string>(), It.IsAny<CancellationToken>()))
            .ThrowsAsync(new InvalidOperationException("storage down"));

        var result = await CreateReader().ReadAsync("tracks/a.mp3");

        result.Should().Be(new AudioMetadata(null, null, null, 0));
    }

    [Fact]
    public async Task ReadAsync_ShouldReturnEmpty_ForNonAudioBytes()
    {
        _storage.Setup(s => s.GetObjectStreamAsync(It.IsAny<string>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync((new MemoryStream(new byte[] { 1, 2, 3, 4 }), "audio/mpeg", 4L));

        var result = await CreateReader().ReadAsync("tracks/broken.mp3");

        result.Title.Should().BeNull();
        result.DurationSeconds.Should().Be(0);
    }

    [Fact]
    public async Task ReadAsync_ShouldPropagateCancellation()
    {
        _storage.Setup(s => s.GetObjectStreamAsync(It.IsAny<string>(), It.IsAny<CancellationToken>()))
            .ThrowsAsync(new OperationCanceledException());

        var act = () => CreateReader().ReadAsync("tracks/a.mp3");

        await act.Should().ThrowAsync<OperationCanceledException>();
    }

    private AudioMetadataReader CreateReader() =>
        new(_storage.Object, NullLogger<AudioMetadataReader>.Instance);
}
