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

public sealed class MemoriesControllerTests
{
    private readonly Mock<IStorageService> _mockStorage;

    public MemoriesControllerTests()
    {
        _mockStorage = new Mock<IStorageService>();
        _mockStorage.Setup(x => x.GenerateDownloadUrlAsync(It.IsAny<string>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync((string key, CancellationToken _) => $"http://minio:9000/test-bucket/{key}?signature=abc");
    }

    [Fact]
    public async Task GetCarousel_ShouldReturnDownloadUrlForCoverImage()
    {
        await using var db = CreateDbContext();
        var userId = Guid.NewGuid();
        var trackId = Guid.NewGuid();
        var user = new User { Id = userId, Email = "user@example.com", Username = "User", PasswordHash = "hash" };
        var track = new Track
        {
            Id = trackId,
            Title = "Track",
            ArtistName = "Artist",
            Duration = 180,
            LocationName = "Kyiv",
            StorageFileKey = "tracks/test.mp3",
            CoverImageUrl = "covers/test.jpg",
        };
        var memory = new Memory
        {
            TrackId = trackId,
            UserId = userId,
            Content = "Great song",
            CreatedAt = DateTime.UtcNow,
        };

        db.Users.Add(user);
        db.Tracks.Add(track);
        db.Memories.Add(memory);
        await db.SaveChangesAsync();

        var controller = CreateController(db);

        var result = await controller.GetCarousel();

        var ok = result.Should().BeOfType<OkObjectResult>().Subject;
        var items = ok.Value.Should().BeAssignableTo<IReadOnlyList<MemoryCarouselItemDto>>().Subject;

        items.Should().ContainSingle();
        items.Single().CoverImageUrl.Should().Be("http://minio:9000/test-bucket/covers/test.jpg?signature=abc");
    }

    [Fact]
    public async Task GetCarousel_ShouldReturnAtMostLimitItems_OnePerTrack()
    {
        await using var db = CreateDbContext();
        var user = new User { Id = Guid.NewGuid(), Email = "user@example.com", Username = "User", PasswordHash = "hash" };
        db.Users.Add(user);
        for (var i = 0; i < 5; i++)
        {
            var track = new Track { Id = Guid.NewGuid(), Title = $"T{i}", ArtistName = "A", StorageFileKey = $"tracks/{i}.mp3" };
            db.Tracks.Add(track);
            db.Memories.AddRange(
                new Memory { TrackId = track.Id, UserId = user.Id, Content = "first" },
                new Memory { TrackId = track.Id, UserId = user.Id, Content = "second" });
        }
        await db.SaveChangesAsync();

        var result = await CreateController(db).GetCarousel(limit: 3);

        var items = result.Should().BeOfType<OkObjectResult>().Subject
            .Value.Should().BeAssignableTo<IReadOnlyList<MemoryCarouselItemDto>>().Subject;
        items.Should().HaveCount(3);
        items.Select(i => i.TrackId).Should().OnlyHaveUniqueItems();
    }

    [Fact]
    public async Task CreateMemory_ShouldReturnBadRequest_WhenContentEmpty()
    {
        await using var db = CreateDbContext();
        var track = new Track { Id = Guid.NewGuid(), Title = "T", ArtistName = "A", StorageFileKey = "tracks/t.mp3" };
        db.Tracks.Add(track);
        await db.SaveChangesAsync();

        var controller = CreateController(db);
        controller.ControllerContext = TestHelpers.ContextFor(Guid.NewGuid());

        var result = await controller.CreateMemory(track.Id, new CreateMemoryRequestDto { Content = "   " });

        result.Should().BeOfType<BadRequestObjectResult>();
    }

    [Fact]
    public async Task CreateMemory_ShouldReturnUnauthorized_WhenClaimMissing()
    {
        await using var db = CreateDbContext();
        var controller = CreateController(db);
        controller.ControllerContext = TestHelpers.ContextFor(null);

        var result = await controller.CreateMemory(Guid.NewGuid(), new CreateMemoryRequestDto { Content = "Hi" });

        result.Should().BeOfType<UnauthorizedResult>();
    }

    [Fact]
    public async Task GetAllMyMemories_ShouldReturnOnlyCallersMemories()
    {
        await using var db = CreateDbContext();
        var me = new User { Id = Guid.NewGuid(), Email = "me@loca.fm", Username = "Me" };
        var other = new User { Id = Guid.NewGuid(), Email = "o@loca.fm", Username = "Other" };
        var track = new Track { Id = Guid.NewGuid(), Title = "T", ArtistName = "A", StorageFileKey = "tracks/t.mp3" };
        db.Users.AddRange(me, other);
        db.Tracks.Add(track);
        db.Memories.AddRange(
            new Memory { TrackId = track.Id, UserId = me.Id, Content = "Mine" },
            new Memory { TrackId = track.Id, UserId = other.Id, Content = "Theirs" });
        await db.SaveChangesAsync();

        var controller = CreateController(db);
        controller.ControllerContext = TestHelpers.ContextFor(me.Id);

        var result = await controller.GetAllMyMemories();

        var items = result.Should().BeOfType<OkObjectResult>().Subject.Value.Should().BeAssignableTo<IReadOnlyList<MemoryCarouselItemDto>>().Subject;
        items.Should().ContainSingle().Which.MemoryContent.Should().Be("Mine");
    }

    private MemoriesController CreateController(ApplicationDbContext db) => new(db, TestHelpers.CreateMapper(_mockStorage.Object));

    private static ApplicationDbContext CreateDbContext()
    {
        var options = new DbContextOptionsBuilder<ApplicationDbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString())
            .Options;

        return new ApplicationDbContext(options);
    }
}