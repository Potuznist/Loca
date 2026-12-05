using System.ComponentModel.DataAnnotations;

namespace Loca.API.DTOs;

public sealed class RefreshTokenRequestDto
{
    [Required]
    public string RefreshToken { get; init; } = string.Empty;
}
