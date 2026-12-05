using Loca.API.Data;
using Loca.API.Extensions;
using Loca.API.DTOs;
using Loca.API.Interfaces;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Loca.API.Controllers;

[ApiController]
[Route("api/users")]
[Authorize]
public sealed class UsersController : ControllerBase
{
    private readonly ApplicationDbContext _db;
    private readonly IPasswordService _passwords;
    private readonly IRefreshTokenService _refreshTokens;
    private readonly ITokenService _tokenService;
    private readonly IGeocodingService _geocoding;

    public UsersController(
        ApplicationDbContext db,
        IPasswordService passwords,
        IGeocodingService geocoding,
        IRefreshTokenService refreshTokens,
        ITokenService tokenService)
    {
        _db = db;
        _passwords = passwords;
        _refreshTokens = refreshTokens;
        _tokenService = tokenService;
        _geocoding = geocoding;
    }

    [HttpGet("me")]
    public async Task<ActionResult<UserProfileDto>> GetMe(CancellationToken ct = default)
    {
        var userId = User.GetUserId();
        if (userId is null)
            return Unauthorized();

        var user = await _db.Users
            .AsNoTracking()
            .FirstOrDefaultAsync(u => u.Id == userId, ct);

        if (user is null)
            return Unauthorized();

        return Ok(new UserProfileDto
        {
            Id = user.Id,
            Email = user.Email,
            Username = user.Username,
            City = user.City,
            CreatedAt = user.CreatedAt,
            LikedTracksCount = await CountLikedTracksAsync(user.Id, ct),
        });
    }

    [HttpPut("me")]
    public async Task<IActionResult> UpdateMe(
        [FromBody] UpdateProfileRequestDto request,
        CancellationToken ct = default)
    {
        var userId = User.GetUserId();
        if (userId is null)
            return Unauthorized();

        if (string.IsNullOrWhiteSpace(request.Email))
            return BadRequest(new { message = "Email is required." });

        var email = request.Email.Trim().ToLowerInvariant();

        var emailTaken = await _db.Users.AnyAsync(u => u.Email == email && u.Id != userId, ct);
        if (emailTaken)
            return Conflict(new { message = "Email already taken." });

        var user = await _db.Users.FirstOrDefaultAsync(u => u.Id == userId, ct);
        if (user is null)
            return Unauthorized();

        user.Email = email;
        user.City = string.IsNullOrWhiteSpace(request.City) ? null : request.City.Trim();
        if (request.Username is not null)
            user.Username = string.IsNullOrWhiteSpace(request.Username) ? null : request.Username.Trim();
        try
        {
            await _db.SaveChangesAsync(ct);
        }
        catch (DbUpdateException ex) when (ex.IsUniqueViolation())
        {
            // Email зайняли між перевіркою і збереженням
            return Conflict(new { message = "Email already taken." });
        }
        return NoContent();
    }

    [HttpPut("me/location")]
    public async Task<ActionResult<UserProfileDto>> UpdateLocation(
        [FromBody] UpdateLocationRequestDto request,
        CancellationToken ct = default)
    {
        var userId = User.GetUserId();
        if (userId is null)
            return Unauthorized();

        if (request.Latitude < -90 || request.Latitude > 90 ||
            request.Longitude < -180 || request.Longitude > 180)
            return BadRequest(new { message = "Invalid coordinates." });

        var user = await _db.Users.FirstOrDefaultAsync(u => u.Id == userId, ct);
        if (user is null)
            return Unauthorized();

        var city = await _geocoding.ResolveCityAsync(request.Latitude, request.Longitude, ct);
        if (string.IsNullOrWhiteSpace(city))
            return UnprocessableEntity(new { message = "Could not resolve city from coordinates." });

        user.City = city;
        await _db.SaveChangesAsync(ct);

        return Ok(new UserProfileDto
        {
            Id = user.Id,
            Email = user.Email,
            Username = user.Username,
            City = user.City,
            CreatedAt = user.CreatedAt,
            LikedTracksCount = await CountLikedTracksAsync(user.Id, ct),
        });
    }

    [HttpPut("me/password")]
    public async Task<IActionResult> ChangePassword(
        [FromBody] ChangePasswordRequestDto request,
        CancellationToken ct = default)
    {
        var userId = User.GetUserId();
        if (userId is null)
            return Unauthorized();

        if (string.IsNullOrWhiteSpace(request.CurrentPassword) || string.IsNullOrWhiteSpace(request.NewPassword))
            return BadRequest(new { message = "CurrentPassword and NewPassword are required." });

        // Має збігатися з [MinLength(8)] у UserLoginRequestDto, інакше користувач не зможе увійти
        if (request.NewPassword.Length < 8)
            return BadRequest(new { message = "New password must be at least 8 characters." });

        var user = await _db.Users.FirstOrDefaultAsync(u => u.Id == userId, ct);
        if (user is null)
            return Unauthorized();

        if (!_passwords.Verify(user, request.CurrentPassword))
            return BadRequest(new { message = "Current password is incorrect." });

        user.PasswordHash = _passwords.Hash(user, request.NewPassword);
        await _db.SaveChangesAsync(ct);

        // Пароль змінено — завершуємо всі інші сесії, а цій видаємо нову пару токенів
        await _refreshTokens.RevokeAllAsync(user.Id, ct);
        return Ok(new AuthTokensResponseDto
        {
            Token = _tokenService.GenerateToken(user),
            RefreshToken = await _refreshTokens.IssueAsync(user, ct),
        });
    }

    // Рахує БД, а не завантажуємо всі лайки заради кількості
    private Task<int> CountLikedTracksAsync(Guid userId, CancellationToken ct) =>
        _db.UserLikedTracks.CountAsync(x => x.UserId == userId, ct);
}
