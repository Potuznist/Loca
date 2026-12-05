using FluentAssertions;
using Loca.API.Interfaces;
using Loca.API.Models;
using Loca.API.Services;
using Microsoft.EntityFrameworkCore;
using Moq;

namespace Loca.API.Tests.Services;

public sealed class TrackSyncServiceTests
{
    private readonly Mock<IStorageService> _storage = new();
    private readonly Mock<IAudioMetadataReader> _metadata = new();

    public TrackSyncServiceTests()
    {
        // За замовчуванням теги відсутні — назва береться з імені файлу
        _metadata.Setup(m => m.ReadAsync(It.IsAny<string>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(new AudioMetadata(null, null, null, 0));
    }

    [Fact]
    public async Task Sync_ShouldNotImportSongsThatAlreadyExist()
    {
        await using var db = TestHelpers.CreateDbContext();
        var album = new Album { Id = Guid.NewGuid(), Title = "Al", ArtistName = "Unknown Artist" };
        db.Albums.Add(album);
        db.Tracks.Add(new Track { Title = "Song", ArtistName = "Unknown Artist", Duration = 5, StorageFileKey = "tracks/orig_Band - Song.mp3", AlbumId = album.Id });
        await db.SaveChangesAsync();

        _storage.Setup(s => s.ListObjectKeysAsync(It.IsAny<CancellationToken>()))
            .ReturnsAsync(new[]
            {
                "tracks/orig_Band - Song.mp3",
                "tracks/copy_Band - Song.mp3",   // стара копія вже відомої пісні
                "tracks/n1_Band - New.mp3",
                "tracks/n2_Band - New.mp3",      // дві копії нової пісні — імпортуємо одну
            });

        var result = await CreateService(db).SyncAsync();

        var titles = await db.Tracks.Select(t => t.Title).ToListAsync();
        titles.Should().BeEquivalentTo(new[] { "Song", "New" });
        result.NewTracksCreated.Should().Be(1);
    }

    [Fact]
    public async Task Sync_ShouldNotAssignOwnerToImportedTracks()
    {
        await using var db = TestHelpers.CreateDbContext();
        _storage.Setup(s => s.ListObjectKeysAsync(It.IsAny<CancellationToken>()))
            .ReturnsAsync(new[] { "tracks/n1_Band - New.mp3" });

        await CreateService(db).SyncAsync();

        var imported = await db.Tracks.SingleAsync();
        imported.OwnerId.Should().BeNull();
    }

    [Fact]
    public async Task Sync_ShouldUseId3TagsAndMatchingCover()
    {
        await using var db = TestHelpers.CreateDbContext();
        _storage.Setup(s => s.ListObjectKeysAsync(It.IsAny<CancellationToken>()))
            .ReturnsAsync(new[] { "tracks/song.mp3", "tracks/song.jpg", "tracks/notes.txt" });
        _metadata.Setup(m => m.ReadAsync("tracks/song.mp3", It.IsAny<CancellationToken>()))
            .ReturnsAsync(new AudioMetadata("Real Title", "Real Artist", "Real Album", 215));

        var result = await CreateService(db).SyncAsync();

        result.AudioFilesScanned.Should().Be(1);
        var track = await db.Tracks.SingleAsync();
        track.Title.Should().Be("Real Title");
        track.ArtistName.Should().Be("Real Artist");
        (await db.Albums.SingleAsync(a => a.Id == track.AlbumId)).Title.Should().Be("Real Album");
        track.Duration.Should().Be(215);
        track.CoverImageUrl.Should().Be("tracks/song.jpg");
    }

    [Fact]
    public async Task Sync_ShouldLinkTracksToAlbumByNameAndArtist()
    {
        await using var db = TestHelpers.CreateDbContext();
        var existing = new Album { Id = Guid.NewGuid(), Title = "Shared", ArtistName = "A" };
        db.Albums.Add(existing);
        await db.SaveChangesAsync();

        _storage.Setup(s => s.ListObjectKeysAsync(It.IsAny<CancellationToken>()))
            .ReturnsAsync(new[] { "tracks/1.mp3", "tracks/2.mp3", "tracks/3.mp3", "tracks/4.mp3" });
        _metadata.Setup(m => m.ReadAsync("tracks/1.mp3", It.IsAny<CancellationToken>()))
            .ReturnsAsync(new AudioMetadata("One", "A", "Shared", 10));
        _metadata.Setup(m => m.ReadAsync("tracks/2.mp3", It.IsAny<CancellationToken>()))
            .ReturnsAsync(new AudioMetadata("Two", "B", "Shared", 10));
        _metadata.Setup(m => m.ReadAsync("tracks/3.mp3", It.IsAny<CancellationToken>()))
            .ReturnsAsync(new AudioMetadata("Three", "B", "Shared", 10));
        _metadata.Setup(m => m.ReadAsync("tracks/4.mp3", It.IsAny<CancellationToken>()))
            .ReturnsAsync(new AudioMetadata("Four", "B", "Other", 10));

        await CreateService(db).SyncAsync();

        var tracks = await db.Tracks.ToDictionaryAsync(t => t.Title);
        tracks["One"].AlbumId.Should().Be(existing.Id);
        tracks["Two"].AlbumId.Should().Be(tracks["Three"].AlbumId);
        tracks["Two"].AlbumId.Should().NotBe(existing.Id);
        tracks["Four"].AlbumId.Should().NotBe(tracks["Two"].AlbumId);

        var albums = await db.Albums.ToListAsync();
        albums.Should().HaveCount(3);
        albums.Should().NotContain(a => a.Title == "Synced Tracks");
    }

    [Fact]
    public async Task Sync_ShouldFillMissingMetadataOfExistingTrack()
    {
        await using var db = TestHelpers.CreateDbContext();
        var album = new Album { Id = Guid.NewGuid(), Title = "Unknown Album", ArtistName = "A" };
        db.Albums.Add(album);
        db.Tracks.Add(new Track { Title = "Kept", ArtistName = "A", Duration = 0, StorageFileKey = "tracks/a.mp3", AlbumId = album.Id });
        await db.SaveChangesAsync();
        _storage.Setup(s => s.ListObjectKeysAsync(It.IsAny<CancellationToken>()))
            .ReturnsAsync(new[] { "tracks/a.mp3" });
        _metadata.Setup(m => m.ReadAsync("tracks/a.mp3", It.IsAny<CancellationToken>()))
            .ReturnsAsync(new AudioMetadata("Other", "B", "Tagged Album", 99));

        var result = await CreateService(db).SyncAsync();

        result.ExistingTracksUpdated.Should().Be(1);
        var track = await db.Tracks.SingleAsync();
        track.Title.Should().Be("Kept");          // заповнені поля не перезаписуються
        track.Duration.Should().Be(99);
        // Трек переходить в альбом з назвою з тегів, а не перейменовує спільний «Unknown Album»
        track.AlbumId.Should().NotBe(album.Id);
        (await db.Albums.SingleAsync(a => a.Id == track.AlbumId)).Title.Should().Be("Tagged Album");
    }

    private TrackSyncService CreateService(Loca.API.Data.ApplicationDbContext db) =>
        new(db, _storage.Object, _metadata.Object);
}
