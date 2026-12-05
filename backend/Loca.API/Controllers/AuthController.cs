using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;
using Loca.API.Data;
using Loca.API.DTOs;
using Loca.API.Interfaces;
using Loca.API.Models;

namespace Loca.API.Controllers;

[ApiController]
[Route("api/[controller]")]
[EnableRateLimiting("auth")]
public sealed class AuthController : ControllerBase
{
    private readonly ApplicationDbContext _db;
    private readonly ITokenService _tokenService;
    private readonly IPasswordService _passwords;
    private readonly IRefreshTokenService _refreshTokens;

    public AuthController(
        ApplicationDbContext db,
        ITokenService tokenService,
        IPasswordService passwords,
        IRefreshTokenService refreshTokens)
    {
        _db = db;
        _tokenService = tokenService;
        _passwords = passwords;
        _refreshTokens = refreshTokens;
    }

    [HttpPost("register")]
    public async Task<IActionResult> Register(
        [FromBody] UserRegisterRequestDto request,
        CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(request.Email) || string.IsNullOrWhiteSpace(request.Password))
            return BadRequest(new { message = "Email and password are required." });

        var email = request.Email.Trim().ToLowerInvariant();

        var exists = await _db.Users.AnyAsync(u => u.Email == email, ct);
        if (exists)
            return Conflict(new { message = "Email already exists." });

        var user = new User
        {
            Email = email,
            Username = string.IsNullOrWhiteSpace(request.Name) ? null : request.Name.Trim(),
            CreatedAt = DateTime.UtcNow,
        };
        user.PasswordHash = _passwords.Hash(user, request.Password);

        _db.Users.Add(user);
        try
        {
            await _db.SaveChangesAsync(ct);
        }
        catch (DbUpdateException ex) when (ex.IsUniqueViolation())
        {
            // Одночасна реєстрація з тим самим email — спрацював унікальний індекс
            return Conflict(new { message = "Email already exists." });
        }

        return Created(string.Empty, await IssueTokensAsync(user, ct));
    }

    [HttpPost("login")]
    public async Task<IActionResult> Login(
        [FromBody] UserLoginRequestDto request,
        CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(request.Email) || string.IsNullOrWhiteSpace(request.Password))
            return BadRequest(new { message = "Email and password are required." });

        var email = request.Email.Trim().ToLowerInvariant();

        var user = await _db.Users.FirstOrDefaultAsync(u => u.Email == email, ct);
        if (user is null)
            return Unauthorized(new { message = "Invalid credentials." });

        var oldHash = user.PasswordHash;
        if (!_passwords.Verify(user, request.Password))
            return Unauthorized(new { message = "Invalid credentials." });

        // Застарілий хеш замінено на актуальний — зберігаємо
        if (user.PasswordHash != oldHash)
            await _db.SaveChangesAsync(ct);

        return Ok(await IssueTokensAsync(user, ct));
    }

    /// <summary>Обмінює refresh-токен на нову пару токенів (старий refresh-токен більше не діє).</summary>
    [HttpPost("refresh")]
    public async Task<IActionResult> Refresh(
        [FromBody] RefreshTokenRequestDto request,
        CancellationToken ct = default)
    {
        var rotated = await _refreshTokens.RotateAsync(request.RefreshToken, ct);
        if (rotated is null)
            return Unauthorized(new { message = "Invalid or expired refresh token." });

        var (user, refreshToken) = rotated.Value;
        return Ok(new AuthTokensResponseDto
        {
            Token = _tokenService.GenerateToken(user),
            RefreshToken = refreshToken,
        });
    }

    /// <summary>Вихід: відкликає refresh-токен цієї сесії. Access-токен доживає свої хвилини.</summary>
    [HttpPost("logout")]
    public async Task<IActionResult> Logout(
        [FromBody] RefreshTokenRequestDto request,
        CancellationToken ct = default)
    {
        await _refreshTokens.RevokeAsync(request.RefreshToken, ct);
        return NoContent();
    }

    private async Task<AuthTokensResponseDto> IssueTokensAsync(User user, CancellationToken ct) => new()
    {
        Token = _tokenService.GenerateToken(user),
        RefreshToken = await _refreshTokens.IssueAsync(user, ct),
    };
}
