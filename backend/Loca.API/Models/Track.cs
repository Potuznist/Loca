namespace Loca.API.Models;

public class Track
{
    public Guid Id { get; set; }

    public string Title { get; set; } = string.Empty;
    public string ArtistName { get; set; } = string.Empty;
    public string? CoverImageUrl { get; set; }

    public int Duration { get; set; }
    public string LocationName { get; set; } = string.Empty;

    // ID3 Album tag value (used for grouping tracks into albums)
    public string? AlbumName { get; set; } = string.Empty;

    public string StorageFileKey { get; set; } = string.Empty;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    public string? Legend { get; set; }

    // Користувач, який завантажив трек (null для сід-даних та старих записів)
    public Guid? OwnerId { get; set; }
    public User? Owner { get; set; }

    public Guid AlbumId { get; set; }
    public Album? Album { get; set; }

    public ICollection<UserLikedTrack> UserLikedTracks { get; set; } = new List<UserLikedTrack>();
    public ICollection<Memory> Memories { get; set; } = new List<Memory>();
}

