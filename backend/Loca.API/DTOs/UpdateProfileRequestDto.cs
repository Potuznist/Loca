using System.ComponentModel.DataAnnotations;

namespace Loca.API.DTOs;

public sealed class UpdateProfileRequestDto
{
    [Required]
    [EmailAddress]
    [MaxLength(256)]
    public string Email { get; init; } = string.Empty;

    [MaxLength(100)]
    public string? City { get; init; }

    // null — не змінювати ім'я користувача
    [MaxLength(50)]
    public string? Username { get; init; }
}
