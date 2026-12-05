using System.Security.Claims;
using FluentAssertions;
using Loca.API.Controllers;
using Loca.API.Data;
using Loca.API.DTOs;
using Loca.API.Interfaces;
using Loca.API.Models;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Hosting;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Moq;

namespace Loca.API.Tests.Controllers;

public sealed class TracksControllerTests
{
    private readonly Mock<IStorageService> _mockStorage;
    private readonly Mock<ITrackSyncService> _mockSync = new();

    public TracksControllerTests()
    {
        _mockStorage = new Mock<IStorageService>();
        _mockStorage.Setup(x => x.GenerateDownloadUrlAsync(
                It.IsAny<string>(),
                It.IsAny<CancellationToken>()))
            .ReturnsAsync("http://minio:9000/test-bucket/tracks/test.mp3?signature=abc");
        // За замовчуванням завантажений файл існує і вкладається в ліміт
        _mockStorage.Setup(x => x.GetObjectSizeAsync(It.IsAny<string>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(1024L);
    }

    [Fact]
    public async Task GetNearby_ShouldReturnTracksOrderedByCreatedAtDescending()
    {
        await using var db = CreateDbContext();
        db.Tracks.AddRange(
            new Track { Title = "Older", ArtistName = "A", Duration = 10, LocationName = "Kyiv", StorageFileKey = "tracks/1.mp3", CreatedAt = DateTime.UtcNow.AddDays(-2) },
            new Track { Title = "Newer", ArtistName = "B", Duration = 12, LocationName = "Kyiv", StorageFileKey = "tracks/2.mp3", CreatedAt = DateTime.UtcNow.AddDays(-1) });
        await db.SaveChangesAsync();

        var controller = CreateController(db);
        var result = await controller.GetNearby(null, null);

        var ok = result.Result.Should().BeOfType<OkObjectResult>().Subject;
        var tracks = ok.Value.Should().BeAssignableTo<IReadOnlyList<TrackResponseDto>>().Subject;
        tracks.Select(t => t.Title).Should().ContainInOrder("Newer", "Older");
        tracks.Should().AllSatisfy(t => t.StreamUrl.Should().NotBeNull());
    }

    [Fact]
    public async Task GetNearby_ShouldFilterByTrimmedLocationName()
    {
        await using var db = CreateDbContext();
        db.Tracks.AddRange(
            new Track { Title = "One", ArtistName = "A", Duration = 10, LocationName = "Kyiv", StorageFileKey = "tracks/1.mp3" },
            new Track { Title = "Two", ArtistName = "B", Duration = 12, LocationName = "Lviv", StorageFileKey = "tracks/2.mp3" });
        await db.SaveChangesAsync();

        var controller = CreateController(db);
        var result = await controller.GetNearby(" Kyiv ", null);

        var ok = result.Result.Should().BeOfType<OkObjectResult>().Subject;
        var tracks = ok.Value.Should().BeAssignableTo<IReadOnlyList<TrackResponseDto>>().Subject;
        tracks.Should().HaveCount(1);
        tracks.Single().Title.Should().Be("One");
    }

    [Fact]
    public async Task GetNearby_ShouldPageWithLimitAndSkip()
    {
        await using var db = CreateDbContext();
        for (var i = 0; i < 5; i++)
        {
            db.Tracks.Add(new Track { Title = $"T{i}", ArtistName = "A", Duration = 1, StorageFileKey = $"tracks/{i}.mp3", CreatedAt = DateTime.UtcNow.AddMinutes(-i) });
        }
        await db.SaveChangesAsync();

        var result = await CreateController(db).GetNearby(null, null, limit: 2, skip: 1);

        var tracks = result.Result.Should().BeOfType<OkObjectResult>().Subject
            .Value.Should().BeAssignableTo<IReadOnlyList<TrackResponseDto>>().Subject;
        tracks.Select(t => t.Title).Should().Equal("T1", "T2");
    }

    [Theory]
    [InlineData(0, 50)]
    [InlineData(1000, 100)]
    public async Task GetNearby_ShouldClampLimit(int requested, int expected)
    {
        await using var db = CreateDbContext();
        for (var i = 0; i < 120; i++)
        {
            db.Tracks.Add(new Track { Title = $"T{i}", ArtistName = "A", Duration = 1, StorageFileKey = $"tracks/{i}.mp3" });
        }
        await db.SaveChangesAsync();

        var result = await CreateController(db).GetNearby(null, null, limit: requested);

        result.Result.Should().BeOfType<OkObjectResult>().Subject
            .Value.Should().BeAssignableTo<IReadOnlyList<TrackResponseDto>>().Subject
            .Should().HaveCount(expected);
    }

    [Fact]
    public async Task GetLiked_ShouldReturnTracksAndTotalDuration()
    {
        await using var db = CreateDbContext();
        var user = new User { Email = "user@example.com", Username = "User", PasswordHash = "hash" };
        var firstTrack = new Track { Title = "One", ArtistName = "A", Duration = 10, LocationName = "Kyiv", StorageFileKey = "tracks/1.mp3", CreatedAt = DateTime.UtcNow.AddDays(-2) };
        var secondTrack = new Track { Title = "Two", ArtistName = "B", Duration = 12, LocationName = "Lviv", StorageFileKey = "tracks/2.mp3", CreatedAt = DateTime.UtcNow.AddDays(-1) };

        db.Users.Add(user);
        db.Tracks.AddRange(firstTrack, secondTrack);
        db.UserLikedTracks.AddRange(
            new UserLikedTrack { UserId = user.Id, TrackId = firstTrack.Id },
            new UserLikedTrack { UserId = user.Id, TrackId = secondTrack.Id });
        await db.SaveChangesAsync();

        var controller = CreateController(db);
        controller.ControllerContext = BuildControllerContext(user.Id.ToString());

        var result = await controller.GetLiked();

        var ok = result.Result.Should().BeOfType<OkObjectResult>().Subject;
        var payload = ok.Value.Should().BeOfType<LikedTracksResponseDto>().Subject;
        payload.Tracks.Should().HaveCount(2);
        payload.TotalDurationSeconds.Should().Be(22);
    }

    [Fact]
    public async Task LikeTrack_ShouldReturnUnauthorized_WhenUserClaimIsInvalid()
    {
        await using var db = CreateDbContext();
        var controller = CreateController(db);
        controller.ControllerContext = BuildControllerContext("not-a-guid");

        var result = await controller.ToggleLike(Guid.NewGuid());

        result.Result.Should().BeOfType<UnauthorizedResult>();
    }

    [Fact]
    public async Task LikeTrack_ShouldReturnNotFound_WhenTrackDoesNotExist()
    {
        await using var db = CreateDbContext();
        var user = new User { Email = "user@example.com", Username = "User", PasswordHash = "hash" };
        db.Users.Add(user);
        await db.SaveChangesAsync();

        var controller = CreateController(db);
        controller.ControllerContext = BuildControllerContext(user.Id.ToString());

        var result = await controller.ToggleLike(Guid.NewGuid());

        result.Result.Should().BeOfType<NotFoundResult>();
    }

    [Fact]
    public async Task ToggleLike_ShouldAddAndRemove_WhenCalledTwice()
    {
        await using var db = CreateDbContext();
        var user = new User { Email = "user@example.com", Username = "User", PasswordHash = "hash" };
        var track = new Track { Title = "Track", ArtistName = "Artist", Duration = 10, LocationName = "Kyiv", StorageFileKey = "tracks/test.mp3" };
        db.Users.Add(user);
        db.Tracks.Add(track);
        await db.SaveChangesAsync();

        var controller = CreateController(db);
        controller.ControllerContext = BuildControllerContext(user.Id.ToString());

        var first = await controller.ToggleLike(track.Id);
        var second = await controller.ToggleLike(track.Id);

        var ok1 = first.Result.Should().BeOfType<OkObjectResult>().Subject;
        var ok2 = second.Result.Should().BeOfType<OkObjectResult>().Subject;

        ok1.Value.Should().BeOfType<TrackLikeToggleResponseDto>().Which.IsLiked.Should().BeTrue();
        ok2.Value.Should().BeOfType<TrackLikeToggleResponseDto>().Which.IsLiked.Should().BeFalse();

        var count = await db.UserLikedTracks.CountAsync(x => x.UserId == user.Id && x.TrackId == track.Id);
        count.Should().Be(0);
    }

    [Fact]
    public async Task GetFeed_ShouldReturnUnauthorized_WhenUserClaimMissing()
    {
        await using var db = CreateDbContext();
        var controller = CreateController(db);

        var result = await controller.GetFeed();

        result.Result.Should().BeOfType<UnauthorizedResult>();
    }

    [Fact]
    public async Task GetFeed_ShouldFilterByUserCity_CaseInsensitive()
    {
        await using var db = CreateDbContext();
        var user = new User { Email = "u@e.com", PasswordHash = "h", City = "Kyiv" };
        db.Users.Add(user);
        db.Tracks.AddRange(
            new Track { Title = "Match1", ArtistName = "A", Duration = 10, LocationName = "kyiv", StorageFileKey = "tracks/1.mp3" },
            new Track { Title = "Match2", ArtistName = "B", Duration = 10, LocationName = "KYIV", StorageFileKey = "tracks/2.mp3" },
            new Track { Title = "Miss",   ArtistName = "C", Duration = 10, LocationName = "Lviv", StorageFileKey = "tracks/3.mp3" });
        await db.SaveChangesAsync();

        var controller = CreateController(db);
        controller.ControllerContext = BuildControllerContext(user.Id.ToString());

        var result = await controller.GetFeed();

        var ok = result.Result.Should().BeOfType<OkObjectResult>().Subject;
        var payload = ok.Value.Should().BeOfType<TrackFeedResponseDto>().Subject;
        payload.City.Should().Be("Kyiv");
        payload.Tracks.Select(t => t.Title).Should().BeEquivalentTo(new[] { "Match1", "Match2" });
        payload.HasMore.Should().BeFalse();
    }

    [Fact]
    public async Task GetFeed_ShouldReturnAllTracks_WhenUserHasNoCity()
    {
        await using var db = CreateDbContext();
        var user = new User { Email = "u@e.com", PasswordHash = "h" };
        db.Users.Add(user);
        db.Tracks.AddRange(
            new Track { Title = "A", ArtistName = "X", Duration = 10, LocationName = "Kyiv", StorageFileKey = "tracks/1.mp3" },
            new Track { Title = "B", ArtistName = "Y", Duration = 10, LocationName = "Lviv", StorageFileKey = "tracks/2.mp3" });
        await db.SaveChangesAsync();

        var controller = CreateController(db);
        controller.ControllerContext = BuildControllerContext(user.Id.ToString());

        var result = await controller.GetFeed();

        var ok = result.Result.Should().BeOfType<OkObjectResult>().Subject;
        var payload = ok.Value.Should().BeOfType<TrackFeedResponseDto>().Subject;
        payload.City.Should().BeNull();
        payload.Tracks.Should().HaveCount(2);
    }

    [Fact]
    public async Task GetFeed_ShouldPaginate_WithSkipAndLimit()
    {
        await using var db = CreateDbContext();
        var user = new User { Email = "u@e.com", PasswordHash = "h", City = "Kyiv" };
        db.Users.Add(user);
        for (var i = 1; i <= 5; i++)
            db.Tracks.Add(new Track { Title = $"T{i}", ArtistName = "A", Duration = 10, LocationName = "Kyiv", StorageFileKey = $"tracks/{i}.mp3" });
        await db.SaveChangesAsync();

        var controller = CreateController(db);
        controller.ControllerContext = BuildControllerContext(user.Id.ToString());

        var page1 = await controller.GetFeed(limit: 3, skip: 0);
        var ok1 = page1.Result.Should().BeOfType<OkObjectResult>().Subject;
        var p1 = ok1.Value.Should().BeOfType<TrackFeedResponseDto>().Subject;
        p1.Tracks.Should().HaveCount(3);
        p1.HasMore.Should().BeTrue();

        var page2 = await controller.GetFeed(limit: 3, skip: 3);
        var ok2 = page2.Result.Should().BeOfType<OkObjectResult>().Subject;
        var p2 = ok2.Value.Should().BeOfType<TrackFeedResponseDto>().Subject;
        p2.Tracks.Should().HaveCount(2);
        p2.HasMore.Should().BeFalse();
    }

    [Fact]
    public async Task Delete_ShouldReturnForbid_WhenCallerIsNotOwner()
    {
        await using var db = CreateDbContext();
        var track = new Track { Title = "T", ArtistName = "A", Duration = 10, StorageFileKey = "tracks/x.mp3", OwnerId = Guid.NewGuid() };
        db.Tracks.Add(track);
        await db.SaveChangesAsync();

        var controller = CreateController(db);
        controller.ControllerContext = BuildControllerContext(Guid.NewGuid().ToString());

        var result = await controller.Delete(track.Id);

        result.Should().BeOfType<ForbidResult>();
        (await db.Tracks.CountAsync()).Should().Be(1);
    }

    [Fact]
    public async Task Delete_ShouldReturnNoContent_WhenCallerIsOwner()
    {
        await using var db = CreateDbContext();
        var ownerId = Guid.NewGuid();
        var track = new Track { Title = "T", ArtistName = "A", Duration = 10, StorageFileKey = "tracks/x.mp3", OwnerId = ownerId };
        db.Tracks.Add(track);
        await db.SaveChangesAsync();

        var controller = CreateController(db);
        controller.ControllerContext = BuildControllerContext(ownerId.ToString());

        var result = await controller.Delete(track.Id);

        result.Should().BeOfType<NoContentResult>();
        (await db.Tracks.CountAsync()).Should().Be(0);
        _mockStorage.Verify(s => s.DeleteObjectAsync("tracks/x.mp3", It.IsAny<CancellationToken>()), Times.Once);
    }

    [Fact]
    public async Task Delete_ShouldRemoveEmptyAlbumAndItsCover()
    {
        await using var db = CreateDbContext();
        var ownerId = Guid.NewGuid();
        var album = new Album { Id = Guid.NewGuid(), Title = "Solo", ArtistName = "A", CoverImageUrl = "tracks/album.jpg" };
        var track = new Track { Title = "T", ArtistName = "A", Duration = 10, StorageFileKey = "tracks/t.mp3", AlbumId = album.Id, OwnerId = ownerId };
        db.Albums.Add(album);
        db.Tracks.Add(track);
        await db.SaveChangesAsync();

        var controller = CreateController(db);
        controller.ControllerContext = BuildControllerContext(ownerId.ToString());

        await controller.Delete(track.Id);

        (await db.Albums.CountAsync()).Should().Be(0);
        _mockStorage.Verify(s => s.DeleteObjectAsync("tracks/album.jpg", It.IsAny<CancellationToken>()), Times.Once);
    }

    [Fact]
    public async Task Delete_ShouldKeepAlbum_WhenOtherTracksRemain()
    {
        await using var db = CreateDbContext();
        var ownerId = Guid.NewGuid();
        var album = new Album { Id = Guid.NewGuid(), Title = "Duo", ArtistName = "A" };
        var track = new Track { Title = "T1", ArtistName = "A", Duration = 10, StorageFileKey = "tracks/1.mp3", AlbumId = album.Id, OwnerId = ownerId };
        db.Albums.Add(album);
        db.Tracks.AddRange(track, new Track { Title = "T2", ArtistName = "A", Duration = 10, StorageFileKey = "tracks/2.mp3", AlbumId = album.Id });
        await db.SaveChangesAsync();

        var controller = CreateController(db);
        controller.ControllerContext = BuildControllerContext(ownerId.ToString());

        await controller.Delete(track.Id);

        (await db.Albums.CountAsync()).Should().Be(1);
    }

    [Fact]
    public async Task Delete_ShouldKeepStorageObject_WhenAnotherTrackUsesIt()
    {
        await using var db = CreateDbContext();
        var ownerId = Guid.NewGuid();
        var track = new Track { Title = "T", ArtistName = "A", Duration = 10, StorageFileKey = "tracks/a.mp3", CoverImageUrl = "tracks/cover.png", OwnerId = ownerId };
        db.Tracks.AddRange(track, new Track { Title = "U", ArtistName = "A", Duration = 10, StorageFileKey = "tracks/b.mp3", CoverImageUrl = "tracks/cover.png" });
        await db.SaveChangesAsync();

        var controller = CreateController(db);
        controller.ControllerContext = BuildControllerContext(ownerId.ToString());

        await controller.Delete(track.Id);

        _mockStorage.Verify(s => s.DeleteObjectAsync("tracks/a.mp3", It.IsAny<CancellationToken>()), Times.Once);
        _mockStorage.Verify(s => s.DeleteObjectAsync("tracks/cover.png", It.IsAny<CancellationToken>()), Times.Never);
    }

    [Fact]
    public async Task Create_ShouldSetOwnerAndAlbumName_AndTolerateNullLocation()
    {
        await using var db = CreateDbContext();
        var album = new Album { Id = Guid.NewGuid(), Title = "My Album", ArtistName = "A" };
        db.Albums.Add(album);
        await db.SaveChangesAsync();

        var userId = Guid.NewGuid();
        var controller = CreateController(db);
        controller.ControllerContext = BuildControllerContext(userId.ToString());

        var result = await controller.Create(new CreateTrackRequestDto
        {
            Title = "Song",
            ArtistName = "A",
            StorageFileKey = "tracks/song.mp3",
            AlbumId = album.Id,
            Duration = 100,
            LocationName = null,
        });

        result.Result.Should().BeOfType<CreatedAtActionResult>();
        var saved = await db.Tracks.SingleAsync();
        saved.OwnerId.Should().Be(userId);
        saved.AlbumName.Should().Be("My Album");
        saved.LocationName.Should().BeEmpty();
    }

    [Theory]
    [InlineData("covers/../secret.mp3")]
    [InlineData("other/song.mp3")]
    [InlineData("tracks/../x.mp3")]
    public async Task Create_ShouldRejectForeignStorageKeys(string key)
    {
        await using var db = CreateDbContext();
        var album = new Album { Id = Guid.NewGuid(), Title = "Al", ArtistName = "A" };
        db.Albums.Add(album);
        await db.SaveChangesAsync();

        var controller = CreateController(db);
        controller.ControllerContext = BuildControllerContext(Guid.NewGuid().ToString());

        var result = await controller.Create(new CreateTrackRequestDto
        {
            Title = "Song", ArtistName = "A", StorageFileKey = key, AlbumId = album.Id, Duration = 100,
        });

        result.Result.Should().BeOfType<BadRequestObjectResult>();
        (await db.Tracks.CountAsync()).Should().Be(0);
    }

    [Fact]
    public async Task Create_ShouldReturnConflict_WhenKeyAlreadyUsed()
    {
        await using var db = CreateDbContext();
        var album = new Album { Id = Guid.NewGuid(), Title = "Al", ArtistName = "A" };
        db.Albums.Add(album);
        db.Tracks.Add(new Track { Title = "Old", ArtistName = "A", Duration = 5, StorageFileKey = "tracks/dup.mp3", AlbumId = album.Id });
        await db.SaveChangesAsync();

        var controller = CreateController(db);
        controller.ControllerContext = BuildControllerContext(Guid.NewGuid().ToString());

        var result = await controller.Create(new CreateTrackRequestDto
        {
            Title = "Song", ArtistName = "A", StorageFileKey = "tracks/dup.mp3", AlbumId = album.Id, Duration = 100,
        });

        result.Result.Should().BeOfType<ConflictObjectResult>();
    }

    [Fact]
    public async Task GetMine_ShouldReturnOnlyOwnedTracks()
    {
        await using var db = CreateDbContext();
        var me = Guid.NewGuid();
        db.Tracks.AddRange(
            new Track { Title = "Mine", ArtistName = "A", Duration = 5, StorageFileKey = "tracks/a.mp3", OwnerId = me },
            new Track { Title = "Theirs", ArtistName = "B", Duration = 5, StorageFileKey = "tracks/b.mp3", OwnerId = Guid.NewGuid() },
            new Track { Title = "Seed", ArtistName = "C", Duration = 5, StorageFileKey = "tracks/c.mp3" });
        await db.SaveChangesAsync();

        var controller = CreateController(db);
        controller.ControllerContext = BuildControllerContext(me.ToString());

        var result = await controller.GetMine();

        var ok = result.Result.Should().BeOfType<OkObjectResult>().Subject;
        var tracks = ok.Value.Should().BeAssignableTo<IReadOnlyList<TrackResponseDto>>().Subject;
        tracks.Should().ContainSingle().Which.Title.Should().Be("Mine");
    }

    [Fact]
    public async Task GetMine_ShouldReturnUnauthorized_WithoutUser()
    {
        await using var db = CreateDbContext();
        var controller = CreateController(db);
        controller.ControllerContext = BuildControllerContext(null);

        var result = await controller.GetMine();

        result.Result.Should().BeOfType<UnauthorizedResult>();
    }

    private TracksController CreateController(ApplicationDbContext db, string environment = "Development")
    {
        var env = new Mock<IWebHostEnvironment>();
        env.SetupGet(e => e.EnvironmentName).Returns(environment);
        var configuration = new ConfigurationBuilder().Build();
        return new TracksController(db, _mockStorage.Object, env.Object, configuration, _mockSync.Object, TestHelpers.CreateMapper(_mockStorage.Object));
    }

    [Fact]
    public async Task Sync_ShouldReturnNotFound_OutsideDevelopment()
    {
        await using var db = CreateDbContext();
        var controller = CreateController(db, Environments.Production);
        controller.ControllerContext = BuildControllerContext(Guid.NewGuid().ToString());

        var result = await controller.SyncFromStorage();

        result.Result.Should().BeOfType<NotFoundResult>();
        _mockSync.Verify(s => s.SyncAsync(It.IsAny<CancellationToken>()), Times.Never);
    }

    [Fact]
    public async Task Sync_ShouldDelegateToSyncService_InDevelopment()
    {
        await using var db = CreateDbContext();
        var expected = new TrackSyncResponseDto { AudioFilesScanned = 3, NewTracksCreated = 1 };
        _mockSync.Setup(s => s.SyncAsync(It.IsAny<CancellationToken>())).ReturnsAsync(expected);
        var controller = CreateController(db);
        controller.ControllerContext = BuildControllerContext(Guid.NewGuid().ToString());

        var result = await controller.SyncFromStorage();

        result.Result.Should().BeOfType<OkObjectResult>().Which.Value.Should().BeSameAs(expected);
    }

    [Fact]
    public async Task Create_ShouldRejectAndDeleteOversizedAudio()
    {
        await using var db = CreateDbContext();
        var album = new Album { Id = Guid.NewGuid(), Title = "Al", ArtistName = "A" };
        db.Albums.Add(album);
        await db.SaveChangesAsync();
        _mockStorage.Setup(x => x.GetObjectSizeAsync("tracks/huge.mp3", It.IsAny<CancellationToken>()))
            .ReturnsAsync(51L * 1024 * 1024);

        var controller = CreateController(db);
        controller.ControllerContext = BuildControllerContext(Guid.NewGuid().ToString());

        var result = await controller.Create(new CreateTrackRequestDto
        {
            Title = "Song", ArtistName = "A", StorageFileKey = "tracks/huge.mp3", AlbumId = album.Id, Duration = 100,
        });

        result.Result.Should().BeOfType<BadRequestObjectResult>();
        (await db.Tracks.CountAsync()).Should().Be(0);
        _mockStorage.Verify(s => s.DeleteObjectAsync("tracks/huge.mp3", It.IsAny<CancellationToken>()), Times.Once);
    }

    [Fact]
    public async Task Create_ShouldRejectOversizedCover()
    {
        await using var db = CreateDbContext();
        var album = new Album { Id = Guid.NewGuid(), Title = "Al", ArtistName = "A" };
        db.Albums.Add(album);
        await db.SaveChangesAsync();
        _mockStorage.Setup(x => x.GetObjectSizeAsync("tracks/big.png", It.IsAny<CancellationToken>()))
            .ReturnsAsync(6L * 1024 * 1024);

        var controller = CreateController(db);
        controller.ControllerContext = BuildControllerContext(Guid.NewGuid().ToString());

        var result = await controller.Create(new CreateTrackRequestDto
        {
            Title = "Song", ArtistName = "A", StorageFileKey = "tracks/ok.mp3", CoverImageUrl = "tracks/big.png",
            AlbumId = album.Id, Duration = 100,
        });

        result.Result.Should().BeOfType<BadRequestObjectResult>();
        (await db.Tracks.CountAsync()).Should().Be(0);
    }

    [Fact]
    public async Task Create_ShouldReject_WhenFileWasNotUploaded()
    {
        await using var db = CreateDbContext();
        var album = new Album { Id = Guid.NewGuid(), Title = "Al", ArtistName = "A" };
        db.Albums.Add(album);
        await db.SaveChangesAsync();
        _mockStorage.Setup(x => x.GetObjectSizeAsync("tracks/missing.mp3", It.IsAny<CancellationToken>()))
            .ReturnsAsync((long?)null);

        var controller = CreateController(db);
        controller.ControllerContext = BuildControllerContext(Guid.NewGuid().ToString());

        var result = await controller.Create(new CreateTrackRequestDto
        {
            Title = "Song", ArtistName = "A", StorageFileKey = "tracks/missing.mp3", AlbumId = album.Id, Duration = 100,
        });

        result.Result.Should().BeOfType<BadRequestObjectResult>();
    }

    private static ApplicationDbContext CreateDbContext()
    {
        var options = new DbContextOptionsBuilder<ApplicationDbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString())
            .Options;

        return new ApplicationDbContext(options);
    }

    private static ControllerContext BuildControllerContext(string? userIdClaim)
    {
        var claims = new List<Claim>();
        if (userIdClaim is not null)
        {
            claims.Add(new Claim("userId", userIdClaim));
        }

        var principal = new ClaimsPrincipal(new ClaimsIdentity(claims, "TestAuth"));
        return new ControllerContext
        {
            HttpContext = new DefaultHttpContext
            {
                User = principal,
            },
        };
    }
}
