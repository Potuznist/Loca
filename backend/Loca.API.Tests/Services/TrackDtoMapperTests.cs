using FluentAssertions;
using Loca.API.Interfaces;
using Loca.API.Models;
using Moq;

namespace Loca.API.Tests.Services;

public sealed class TrackDtoMapperTests
{
    private readonly Mock<IStorageService> _mockStorage = new();

    [Fact]
    public async Task MapAsync_ShouldMapAllFieldsAndPresignKeys()
    {
        _mockStorage
            .Setup(s => s.GenerateDownloadUrlAsync(It.IsAny<string>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync((string key, CancellationToken _) => $"https://signed/{key}");
        var track = new Track
        {
            Id = Guid.NewGuid(),
            Title = "Song",
            ArtistName = "Artist",
            StorageFileKey = "tracks/a.mp3",
            CoverImageUrl = "tracks/a.jpg",
            Duration = 120,
            LocationName = "Kyiv",
            AlbumId = Guid.NewGuid(),
            Legend = "Story",
        };

        var dto = await TestHelpers.CreateMapper(_mockStorage.Object).MapAsync(track, isLiked: true);

        dto.Id.Should().Be(track.Id);
        dto.Title.Should().Be("Song");
        dto.ArtistName.Should().Be("Artist");
        dto.Duration.Should().Be(120);
        dto.LocationName.Should().Be("Kyiv");
        dto.AlbumId.Should().Be(track.AlbumId);
        dto.Legend.Should().Be("Story");
        dto.IsLiked.Should().BeTrue();
        dto.StreamUrl.Should().Be("https://signed/tracks/a.mp3");
        dto.CoverImageUrl.Should().Be("https://signed/tracks/a.jpg");
    }

    [Fact]
    public async Task MapAsync_ShouldReturnNullCover_WhenTrackHasNoCover()
    {
        var track = new Track { StorageFileKey = "tracks/a.mp3" };

        var dto = await TestHelpers.CreateMapper(_mockStorage.Object).MapAsync(track, isLiked: false);

        dto.CoverImageUrl.Should().BeNull();
    }

    [Fact]
    public async Task TryPresignAsync_ShouldReturnNull_WhenStorageFails()
    {
        _mockStorage
            .Setup(s => s.GenerateDownloadUrlAsync(It.IsAny<string>(), It.IsAny<CancellationToken>()))
            .ThrowsAsync(new InvalidOperationException("storage down"));

        var url = await TestHelpers.CreateMapper(_mockStorage.Object).TryPresignAsync("tracks/a.mp3");

        url.Should().BeNull();
    }

    [Fact]
    public async Task TryPresignAsync_ShouldRethrowCancellation()
    {
        _mockStorage
            .Setup(s => s.GenerateDownloadUrlAsync(It.IsAny<string>(), It.IsAny<CancellationToken>()))
            .ThrowsAsync(new OperationCanceledException());

        var act = () => TestHelpers.CreateMapper(_mockStorage.Object).TryPresignAsync("tracks/a.mp3");

        await act.Should().ThrowAsync<OperationCanceledException>();
    }

    [Fact]
    public async Task PresignAllAsync_ShouldSkipEmptyAndFailedKeys()
    {
        _mockStorage
            .Setup(s => s.GenerateDownloadUrlAsync("tracks/ok.jpg", It.IsAny<CancellationToken>()))
            .ReturnsAsync("https://signed/ok");
        _mockStorage
            .Setup(s => s.GenerateDownloadUrlAsync("tracks/bad.jpg", It.IsAny<CancellationToken>()))
            .ThrowsAsync(new InvalidOperationException());

        var urls = await TestHelpers.CreateMapper(_mockStorage.Object)
            .PresignAllAsync(new[] { "tracks/ok.jpg", null, "", "tracks/bad.jpg" });

        urls.Should().Equal("https://signed/ok");
    }
}
