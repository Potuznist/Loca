using Loca.API.Data;
using Loca.API.Extensions;
using Loca.API.DTOs;
using Loca.API.Interfaces;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Loca.API.Controllers;

[ApiController]
[Route("api/users")]
[Authorize]
public sealed class UsersController : ControllerBase
{
    private readonly ApplicationDbContext _db;
    private readonly IPasswordHasher<Loca.API.Models.User> _passwordHasher;
    private readonly IGeocodingService _geocoding;

    public UsersController(
        ApplicationDbContext db,
        IPasswordHasher<Loca.API.Models.User> passwordHasher,
        IGeocodingService geocoding)
    {
        _db = db;
        _passwordHasher = passwordHasher;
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
            .Include(u => u.UserLikedTracks)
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
            LikedTracksCount = user.UserLikedTracks.Count,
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

        var user = await _db.Users
            .Include(u => u.UserLikedTracks)
            .FirstOrDefaultAsync(u => u.Id == userId, ct);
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
            LikedTracksCount = user.UserLikedTracks.Count,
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

        if (!VerifyPassword(user, request.CurrentPassword))
            return BadRequest(new { message = "Current password is incorrect." });

        user.PasswordHash = _passwordHasher.HashPassword(user, request.NewPassword);
        await _db.SaveChangesAsync(ct);
        return NoContent();
    }

    private bool VerifyPassword(Loca.API.Models.User user, string password)
    {
        try
        {
            var result = _passwordHasher.VerifyHashedPassword(user, user.PasswordHash, password);
            if (result != PasswordVerificationResult.Failed)
                return true;
        }
        catch (FormatException)
        {
        }

        return user.PasswordHash.StartsWith("$2", StringComparison.Ordinal) && BCrypt.Net.BCrypt.Verify(password, user.PasswordHash);
    }
}
