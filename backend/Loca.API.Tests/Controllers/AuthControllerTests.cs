using Loca.API.Services;
using FluentAssertions;
using Loca.API.Controllers;
using Loca.API.Data;
using Loca.API.DTOs;
using Loca.API.Interfaces;
using Loca.API.Models;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Loca.API.Tests.Controllers;

public sealed class AuthControllerTests
{
    [Fact]
    public async Task Register_ShouldCreateUserAndReturnToken()
    {
        await using var db = CreateDbContext();
        var passwordHasher = new PasswordHasher<User>();
        var controller = new AuthController(db, new FakeTokenService(), new PasswordService(passwordHasher), TestHelpers.RefreshTokens(db));

        var request = new UserRegisterRequestDto
        {
            Email = "  USER@Example.com ",
            Name = "  Alice  ",
            Password = "Password123!",
        };

        var result = await controller.Register(request, CancellationToken.None);

        var created = result.Should().BeOfType<CreatedResult>().Subject;
        ExtractToken(created.Value).Should().Be("test-token");
        created.StatusCode.Should().Be(201);

        var user = await db.Users.SingleAsync();
        user.Email.Should().Be("user@example.com");
        user.Username.Should().Be("Alice");
        user.PasswordHash.Should().NotBeNullOrWhiteSpace();
    }

    [Fact]
    public async Task Register_ShouldReturnConflict_WhenEmailAlreadyExists()
    {
        await using var db = CreateDbContext();
        db.Users.Add(new User
        {
            Email = "user@example.com",
            Username = "Existing",
            PasswordHash = "hash",
        });
        await db.SaveChangesAsync();

        var controller = new AuthController(db, new FakeTokenService(), new PasswordService(new PasswordHasher<User>()), TestHelpers.RefreshTokens(db));
        var request = new UserRegisterRequestDto
        {
            Email = " USER@EXAMPLE.COM ",
            Name = "Another",
            Password = "Password123!",
        };

        var result = await controller.Register(request, CancellationToken.None);

        result.Should().BeOfType<ConflictObjectResult>();
        db.Users.Should().HaveCount(1);
    }

    [Fact]
    public async Task Login_ShouldReturnUnauthorized_WhenUserDoesNotExist()
    {
        await using var db = CreateDbContext();
        var controller = new AuthController(db, new FakeTokenService(), new PasswordService(new PasswordHasher<User>()), TestHelpers.RefreshTokens(db));

        var request = new UserLoginRequestDto
        {
            Email = "missing@example.com",
            Password = "Password123!",
        };

        var result = await controller.Login(request, CancellationToken.None);

        result.Should().BeOfType<UnauthorizedObjectResult>();
    }

    [Fact]
    public async Task Login_ShouldReturnUnauthorized_WhenPasswordIsInvalid()
    {
        await using var db = CreateDbContext();
        var passwordHasher = new PasswordHasher<User>();
        var user = new User
        {
            Email = "user@example.com",
            Username = "User",
        };
        user.PasswordHash = passwordHasher.HashPassword(user, "CorrectPassword123!");
        db.Users.Add(user);
        await db.SaveChangesAsync();

        var controller = new AuthController(db, new FakeTokenService(), new PasswordService(passwordHasher), TestHelpers.RefreshTokens(db));
        var request = new UserLoginRequestDto
        {
            Email = " user@example.com ",
            Password = "WrongPassword123!",
        };

        var result = await controller.Login(request, CancellationToken.None);

        result.Should().BeOfType<UnauthorizedObjectResult>();
    }

    [Fact]
    public async Task Login_ShouldReturnToken_WhenCredentialsAreValid()
    {
        await using var db = CreateDbContext();
        var passwordHasher = new PasswordHasher<User>();
        var user = new User
        {
            Email = "user@example.com",
            Username = "User",
        };
        user.PasswordHash = passwordHasher.HashPassword(user, "Password123!");
        db.Users.Add(user);
        await db.SaveChangesAsync();

        var controller = new AuthController(db, new FakeTokenService(), new PasswordService(passwordHasher), TestHelpers.RefreshTokens(db));
        var request = new UserLoginRequestDto
        {
            Email = " USER@example.com ",
            Password = "Password123!",
        };

        var result = await controller.Login(request, CancellationToken.None);

        var ok = result.Should().BeOfType<OkObjectResult>().Subject;
        ExtractToken(ok.Value).Should().Be("test-token");
    }

    [Fact]
    public async Task Login_ShouldAcceptLegacyBcryptHashes()
    {
        await using var db = CreateDbContext();
        var user = new User
        {
            Email = "user@example.com",
            Username = "User",
            PasswordHash = BCrypt.Net.BCrypt.HashPassword("Password123!"),
        };
        db.Users.Add(user);
        await db.SaveChangesAsync();

        var controller = new AuthController(db, new FakeTokenService(), new PasswordService(new PasswordHasher<User>()), TestHelpers.RefreshTokens(db));
        var request = new UserLoginRequestDto
        {
            Email = "user@example.com",
            Password = "Password123!",
        };

        var result = await controller.Login(request, CancellationToken.None);

        result.Should().BeOfType<OkObjectResult>();

        // Після входу BCrypt-хеш збережено у форматі Identity
        var stored = await db.Users.AsNoTracking().SingleAsync();
        stored.PasswordHash.Should().NotStartWith("$2");
        new PasswordHasher<User>().VerifyHashedPassword(stored, stored.PasswordHash, "Password123!")
            .Should().Be(PasswordVerificationResult.Success);
    }

    [Fact]
    public async Task Login_ShouldReturnRefreshToken_ThatCanBeExchanged()
    {
        await using var db = CreateDbContext();
        var hasher = new PasswordHasher<User>();
        var user = new User { Email = "user@example.com" };
        user.PasswordHash = hasher.HashPassword(user, "Password123!");
        db.Users.Add(user);
        await db.SaveChangesAsync();
        var controller = new AuthController(db, new FakeTokenService(), new PasswordService(hasher), TestHelpers.RefreshTokens(db));

        var login = (OkObjectResult)await controller.Login(new UserLoginRequestDto { Email = "user@example.com", Password = "Password123!" });
        var first = login.Value.Should().BeOfType<AuthTokensResponseDto>().Subject;
        first.RefreshToken.Should().NotBeNullOrWhiteSpace();

        var refreshed = await controller.Refresh(new RefreshTokenRequestDto { RefreshToken = first.RefreshToken });
        var second = refreshed.Should().BeOfType<OkObjectResult>().Subject.Value.Should().BeOfType<AuthTokensResponseDto>().Subject;
        second.Token.Should().Be("test-token");
        second.RefreshToken.Should().NotBe(first.RefreshToken);

        // Старий refresh-токен уже використано
        (await controller.Refresh(new RefreshTokenRequestDto { RefreshToken = first.RefreshToken }))
            .Should().BeOfType<UnauthorizedObjectResult>();
    }

    [Fact]
    public async Task Logout_ShouldRevokeRefreshToken()
    {
        await using var db = CreateDbContext();
        var user = new User { Email = "user@example.com", PasswordHash = "hash" };
        db.Users.Add(user);
        await db.SaveChangesAsync();
        var refreshTokens = TestHelpers.RefreshTokens(db);
        var raw = await refreshTokens.IssueAsync(user);
        var controller = new AuthController(db, new FakeTokenService(), new PasswordService(new PasswordHasher<User>()), refreshTokens);

        (await controller.Logout(new RefreshTokenRequestDto { RefreshToken = raw })).Should().BeOfType<NoContentResult>();

        (await controller.Refresh(new RefreshTokenRequestDto { RefreshToken = raw }))
            .Should().BeOfType<UnauthorizedObjectResult>();
    }

    [Fact]
    public async Task Refresh_ShouldReturnUnauthorized_ForUnknownToken()
    {
        await using var db = CreateDbContext();
        var controller = new AuthController(db, new FakeTokenService(), new PasswordService(new PasswordHasher<User>()), TestHelpers.RefreshTokens(db));

        (await controller.Refresh(new RefreshTokenRequestDto { RefreshToken = "garbage" }))
            .Should().BeOfType<UnauthorizedObjectResult>();
    }

    private static ApplicationDbContext CreateDbContext()
    {
        var options = new DbContextOptionsBuilder<ApplicationDbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString())
            .Options;

        return new ApplicationDbContext(options);
    }

    private static string? ExtractToken(object? payload)
        => (payload as AuthTokensResponseDto)?.Token;

    private sealed class FakeTokenService : ITokenService
    {
        public string GenerateToken(User user) => "test-token";
    }
}
