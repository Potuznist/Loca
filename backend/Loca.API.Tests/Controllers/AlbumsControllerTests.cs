using FluentAssertions;
using Loca.API.Controllers;
using Loca.API.Data;
using Loca.API.DTOs;
using Loca.API.Interfaces;
using Loca.API.Models;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Moq;

namespace Loca.API.Tests.Controllers;

public sealed class AlbumsControllerTests
{
    private readonly Mock<IStorageService> _mockStorage;

    public AlbumsControllerTests()
    {
        _mockStorage = new Mock<IStorageService>();
        _mockStorage.Setup(x => x.GenerateDownloadUrlAsync(It.IsAny<string>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync("http://minio:9000/test-bucket/object?signature=abc");
    }

    [Fact]
    public async Task GetAll_ShouldIncludeTotalDurationSeconds()
    {
        await using var db = CreateDbContext();
        db.Tracks.AddRange(
            new Track { Title = "One", ArtistName = "Artist", AlbumName = "Album", Duration = 11, StorageFileKey = "tracks/1.mp3", CreatedAt = DateTime.UtcNow.AddDays(-2) },
            new Track { Title = "Two", ArtistName = "Artist", AlbumName = "Album", Duration = 13, StorageFileKey = "tracks/2.mp3", CreatedAt = DateTime.UtcNow.AddDays(-1) });
        await db.SaveChangesAsync();

        var controller = CreateController(db);
        var result = await controller.GetAll();

        var ok = result.Result.Should().BeOfType<OkObjectResult>().Subject;
        var albums = ok.Value.Should().BeAssignableTo<IReadOnlyList<AlbumResponseDto>>().Subject;

        albums.Should().ContainSingle();
        albums.Single().TotalDurationSeconds.Should().Be(24);
        albums.Single().TrackCount.Should().Be(2);
    }

    [Fact]
    public async Task GetAlbumTracks_ShouldIncludeTotalDurationSeconds()
    {
        await using var db = CreateDbContext();
        var albumId = Guid.NewGuid();
        db.Tracks.AddRange(
            new Track { Title = "One", ArtistName = "Artist", AlbumName = "Album", Duration = 11, StorageFileKey = "tracks/1.mp3", AlbumId = albumId, CreatedAt = DateTime.UtcNow.AddDays(-2) },
            new Track { Title = "Two", ArtistName = "Artist", AlbumName = "Album", Duration = 13, StorageFileKey = "tracks/2.mp3", AlbumId = albumId, CreatedAt = DateTime.UtcNow.AddDays(-1) });
        await db.SaveChangesAsync();

        var controller = CreateController(db);
        var result = await controller.GetAlbumTracks("Album");

        var ok = result.Result.Should().BeOfType<OkObjectResult>().Subject;
        var album = ok.Value.Should().BeOfType<AlbumWithTracksResponseDto>().Subject;

        album.TotalDurationSeconds.Should().Be(24);
        album.Tracks.Should().HaveCount(2);
    }

    [Fact]
    public async Task Create_ShouldPersistAlbumAndReturnRealId()
    {
        await using var db = CreateDbContext();
        var controller = CreateController(db);

        var result = await controller.Create(new CreateAlbumRequestDto { Title = " New ", ArtistName = "Artist" });

        var created = result.Result.Should().BeOfType<ObjectResult>().Subject;
        created.StatusCode.Should().Be(201);
        var dto = created.Value.Should().BeOfType<AlbumResponseDto>().Subject;
        var stored = await db.Albums.SingleAsync();
        dto.Id.Should().Be(stored.Id);
        stored.Title.Should().Be("New");
    }

    [Fact]
    public async Task Create_ShouldReturnBadRequest_WhenTitleMissing()
    {
        await using var db = CreateDbContext();
        var controller = CreateController(db);

        var result = await controller.Create(new CreateAlbumRequestDto { Title = "", ArtistName = "Artist" });

        result.Result.Should().BeOfType<BadRequestObjectResult>();
    }

    [Theory]
    [InlineData("covers/seed.jpg")]
    [InlineData("other/secret.bin")]
    [InlineData("tracks/../covers/seed.jpg")]
    public async Task Create_ShouldRejectCoverKeysOutsideUploads(string coverKey)
    {
        await using var db = CreateDbContext();
        var controller = CreateController(db);

        var result = await controller.Create(new CreateAlbumRequestDto { Title = "A", ArtistName = "B", CoverImageUrl = coverKey });

        result.Result.Should().BeOfType<BadRequestObjectResult>();
        (await db.Albums.CountAsync()).Should().Be(0);
    }

    [Fact]
    public async Task Create_ShouldRejectCover_WhenObjectNotUploaded()
    {
        await using var db = CreateDbContext();
        _mockStorage.Setup(x => x.ObjectExistsAsync("tracks/ghost.jpg", It.IsAny<CancellationToken>())).ReturnsAsync(false);
        var controller = CreateController(db);

        var result = await controller.Create(new CreateAlbumRequestDto { Title = "A", ArtistName = "B", CoverImageUrl = "tracks/ghost.jpg" });

        result.Result.Should().BeOfType<BadRequestObjectResult>();
    }

    [Fact]
    public async Task Create_ShouldNotAttachInvalidCover_ToExistingAlbum()
    {
        await using var db = CreateDbContext();
        db.Albums.Add(new Album { Id = Guid.NewGuid(), Title = "A", ArtistName = "B" });
        await db.SaveChangesAsync();
        var controller = CreateController(db);

        var result = await controller.Create(new CreateAlbumRequestDto { Title = "A", ArtistName = "B", CoverImageUrl = "covers/seed.jpg" });

        result.Result.Should().BeOfType<BadRequestObjectResult>();
        (await db.Albums.SingleAsync()).CoverImageUrl.Should().BeNull();
    }

    [Fact]
    public async Task Create_ShouldAcceptUploadedCover()
    {
        await using var db = CreateDbContext();
        _mockStorage.Setup(x => x.ObjectExistsAsync("tracks/abc_cover.jpg", It.IsAny<CancellationToken>())).ReturnsAsync(true);
        var controller = CreateController(db);

        await controller.Create(new CreateAlbumRequestDto { Title = "A", ArtistName = "B", CoverImageUrl = "tracks/abc_cover.jpg" });

        (await db.Albums.SingleAsync()).CoverImageUrl.Should().Be("tracks/abc_cover.jpg");
    }

    private AlbumsController CreateController(ApplicationDbContext db) => new(db, _mockStorage.Object, TestHelpers.CreateMapper(_mockStorage.Object));

    private static ApplicationDbContext CreateDbContext()
    {
        var options = new DbContextOptionsBuilder<ApplicationDbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString())
            .Options;

        return new ApplicationDbContext(options);
    }
}