using FluentAssertions;
using Loca.API.Controllers;
using Loca.API.Interfaces;
using Loca.API.Models;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Moq;

namespace Loca.API.Tests.Controllers;

public sealed class PlaylistsControllerTests
{
    private readonly Mock<IStorageService> _mockStorage = new();

    public PlaylistsControllerTests()
    {
        _mockStorage.Setup(x => x.GenerateDownloadUrlAsync(It.IsAny<string>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync((string key, CancellationToken _) => $"http://minio/{key}?sig=1");
    }

    [Fact]
    public async Task GetById_ShouldIncludeStreamUrlAndLikeState()
    {
        await using var db = TestHelpers.CreateDbContext();
        var userId = Guid.NewGuid();
        var track = new Track { Id = Guid.NewGuid(), Title = "T", ArtistName = "A", StorageFileKey = "tracks/t.mp3", LocationName = "Kyiv" };
        var playlist = new Playlist { Id = Guid.NewGuid(), Name = "P", UserId = userId };
        db.Users.Add(new User { Id = userId, Email = "u@loca.fm" });
        db.Tracks.Add(track);
        db.Playlists.Add(playlist);
        db.PlaylistTracks.Add(new PlaylistTrack { PlaylistId = playlist.Id, TrackId = track.Id });
        db.UserLikedTracks.Add(new UserLikedTrack { UserId = userId, TrackId = track.Id });
        await db.SaveChangesAsync();

        var controller = CreateController(db, userId);
        var result = await controller.GetById(playlist.Id);

        var dto = result.Result.Should().BeOfType<OkObjectResult>().Subject.Value.Should().BeOfType<PlaylistDetailResponseDto>().Subject;
        var item = dto.Tracks.Should().ContainSingle().Subject;
        item.StreamUrl.Should().Be("http://minio/tracks/t.mp3?sig=1");
        item.IsLiked.Should().BeTrue();
        item.LocationName.Should().Be("Kyiv");
    }

    [Fact]
    public async Task GetAllForUser_ShouldReturnTrackCountsAndContainsTrack()
    {
        await using var db = TestHelpers.CreateDbContext();
        var userId = Guid.NewGuid();
        var track = new Track { Id = Guid.NewGuid(), Title = "T", ArtistName = "A", StorageFileKey = "tracks/t.mp3" };
        var withTrack = new Playlist { Id = Guid.NewGuid(), Name = "With", UserId = userId };
        var empty = new Playlist { Id = Guid.NewGuid(), Name = "Empty", UserId = userId };
        db.Users.Add(new User { Id = userId, Email = "u@loca.fm" });
        db.Tracks.Add(track);
        db.Playlists.AddRange(withTrack, empty);
        db.PlaylistTracks.Add(new PlaylistTrack { PlaylistId = withTrack.Id, TrackId = track.Id });
        await db.SaveChangesAsync();

        var controller = CreateController(db, userId);
        var result = await controller.GetAllForUser(track.Id);

        var list = result.Result.Should().BeOfType<OkObjectResult>().Subject.Value.Should().BeAssignableTo<IReadOnlyList<PlaylistResponseDto>>().Subject;
        list.Single(p => p.Id == withTrack.Id).TrackCount.Should().Be(1);
        list.Single(p => p.Id == withTrack.Id).ContainsTrack.Should().BeTrue();
        list.Single(p => p.Id == empty.Id).ContainsTrack.Should().BeFalse();
    }

    [Fact]
    public async Task Delete_ShouldReturnNotFound_ForOtherUsersPlaylist()
    {
        await using var db = TestHelpers.CreateDbContext();
        var playlist = new Playlist { Id = Guid.NewGuid(), Name = "P", UserId = Guid.NewGuid() };
        db.Playlists.Add(playlist);
        await db.SaveChangesAsync();

        var controller = CreateController(db, Guid.NewGuid());
        var result = await controller.Delete(playlist.Id);

        result.Should().BeOfType<NotFoundResult>();
        (await db.Playlists.CountAsync()).Should().Be(1);
    }

    private PlaylistsController CreateController(Loca.API.Data.ApplicationDbContext db, Guid userId) =>
        new(db, TestHelpers.CreateMapper(_mockStorage.Object))
        {
            ControllerContext = TestHelpers.ContextFor(userId),
        };
}
