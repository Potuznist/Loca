namespace Loca.API.DTOs;

/// <summary>Пара токенів сесії: короткоживучий JWT для запитів і refresh-токен для його оновлення.</summary>
public sealed class AuthTokensResponseDto
{
    public string Token { get; init; } = string.Empty;
    public string RefreshToken { get; init; } = string.Empty;
}
