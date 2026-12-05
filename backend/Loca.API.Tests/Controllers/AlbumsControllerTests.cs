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
    public async Task GetAll_ShouldReturnRealAlbumIdWithAggregates()
    {
        await using var db = CreateDbContext();
        var album = new Album { Id = Guid.NewGuid(), Title = "Album", ArtistName = "Artist" };
        db.Albums.Add(album);
        db.Tracks.AddRange(
            new Track { Title = "One", ArtistName = "Artist", AlbumName = "Album", AlbumId = album.Id, Duration = 11, StorageFileKey = "tracks/1.mp3", CreatedAt = DateTime.UtcNow.AddDays(-2) },
            new Track { Title = "Two", ArtistName = "Artist", AlbumName = "Album", AlbumId = album.Id, Duration = 13, StorageFileKey = "tracks/2.mp3", CreatedAt = DateTime.UtcNow.AddDays(-1) });
        await db.SaveChangesAsync();

        var result = await CreateController(db).GetAll();

        var ok = result.Result.Should().BeOfType<OkObjectResult>().Subject;
        var albums = ok.Value.Should().BeAssignableTo<IReadOnlyList<AlbumResponseDto>>().Subject;

        var single = albums.Should().ContainSingle().Subject;
        single.Id.Should().Be(album.Id);
        single.Title.Should().Be("Album");
        single.ArtistName.Should().Be("Artist");
        single.TotalDurationSeconds.Should().Be(24);
        single.TrackCount.Should().Be(2);
    }

    [Fact]
    public async Task GetAll_ShouldNotMergeSameTitleFromDifferentArtists_AndSkipEmptyAlbums()
    {
        await using var db = CreateDbContext();
        var first = new Album { Id = Guid.NewGuid(), Title = "Home", ArtistName = "A" };
        var second = new Album { Id = Guid.NewGuid(), Title = "Home", ArtistName = "B" };
        var empty = new Album { Id = Guid.NewGuid(), Title = "Empty", ArtistName = "C" };
        db.Albums.AddRange(first, second, empty);
        db.Tracks.AddRange(
            new Track { Title = "One", ArtistName = "A", AlbumName = "Home", AlbumId = first.Id, Duration = 1, StorageFileKey = "tracks/1.mp3" },
            new Track { Title = "Two", ArtistName = "B", AlbumName = "Home", AlbumId = second.Id, Duration = 1, StorageFileKey = "tracks/2.mp3" });
        await db.SaveChangesAsync();

        var result = await CreateController(db).GetAll();

        var albums = result.Result.Should().BeOfType<OkObjectResult>().Subject
            .Value.Should().BeAssignableTo<IReadOnlyList<AlbumResponseDto>>().Subject;
        albums.Select(a => a.Id).Should().BeEquivalentTo(new[] { first.Id, second.Id });
    }

    [Fact]
    public async Task GetAlbumTracks_ShouldReturnOnlyTracksOfThatAlbum()
    {
        await using var db = CreateDbContext();
        var album = new Album { Id = Guid.NewGuid(), Title = "Album", ArtistName = "Artist" };
        var other = new Album { Id = Guid.NewGuid(), Title = "Album", ArtistName = "Someone else" };
        db.Albums.AddRange(album, other);
        db.Tracks.AddRange(
            new Track { Title = "One", ArtistName = "Artist", AlbumName = "Album", Duration = 11, StorageFileKey = "tracks/1.mp3", AlbumId = album.Id, CreatedAt = DateTime.UtcNow.AddDays(-2), Legend = "Story" },
            new Track { Title = "Two", ArtistName = "Artist", AlbumName = "Album", Duration = 13, StorageFileKey = "tracks/2.mp3", AlbumId = album.Id, CreatedAt = DateTime.UtcNow.AddDays(-1) },
            new Track { Title = "Foreign", ArtistName = "Someone else", AlbumName = "Album", Duration = 7, StorageFileKey = "tracks/3.mp3", AlbumId = other.Id });
        await db.SaveChangesAsync();

        var result = await CreateController(db).GetAlbumTracks(album.Id);

        var ok = result.Result.Should().BeOfType<OkObjectResult>().Subject;
        var dto = ok.Value.Should().BeOfType<AlbumWithTracksResponseDto>().Subject;

        dto.Id.Should().Be(album.Id);
        dto.ArtistName.Should().Be("Artist");
        dto.TotalDurationSeconds.Should().Be(24);
        dto.Tracks.Select(t => t.Title).Should().Equal("Two", "One");
        dto.Tracks.Single(t => t.Title == "One").Legend.Should().Be("Story");
    }

    [Fact]
    public async Task GetAlbumTracks_ShouldReturnNotFound_WhenAlbumMissing()
    {
        await using var db = CreateDbContext();

        var result = await CreateController(db).GetAlbumTracks(Guid.NewGuid());

        result.Result.Should().BeOfType<NotFoundResult>();
    }

    [Fact]
    public async Task GetMapData_ShouldUseRealAlbumIds()
    {
        await using var db = CreateDbContext();
        var album = new Album { Id = Guid.NewGuid(), Title = "Album", ArtistName = "Artist" };
        db.Albums.Add(album);
        db.Tracks.Add(new Track { Title = "One", ArtistName = "Artist", AlbumName = "Album", AlbumId = album.Id, Duration = 1, StorageFileKey = "tracks/1.mp3", LocationName = "Kyiv" });
        await db.SaveChangesAsync();

        var result = await CreateController(db).GetMapData();

        var entries = result.Result.Should().BeOfType<OkObjectResult>().Subject
            .Value.Should().BeAssignableTo<IReadOnlyList<ArtistMapEntryDto>>().Subject;
        var entry = entries.Should().ContainSingle().Subject;
        entry.LocationName.Should().Be("Kyiv");
        var mapAlbum = entry.Albums.Should().ContainSingle().Subject;
        mapAlbum.Id.Should().Be(album.Id);
        mapAlbum.Title.Should().Be("Album");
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