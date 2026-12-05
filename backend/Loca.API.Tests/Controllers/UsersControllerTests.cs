using Loca.API.Services;
using FluentAssertions;
using Loca.API.Controllers;
using Loca.API.Interfaces;
using Loca.API.Models;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Moq;

namespace Loca.API.Tests.Controllers;

public sealed class UsersControllerTests
{
    private readonly PasswordHasher<User> _hasher = new();

    [Fact]
    public async Task ChangePassword_ShouldRejectPasswordsShorterThanEight()
    {
        await using var db = TestHelpers.CreateDbContext();
        var user = await SeedUserAsync(db, "oldpassword");
        var controller = CreateController(db, user.Id);

        var result = await controller.ChangePassword(new ChangePasswordRequestDto
        {
            CurrentPassword = "oldpassword",
            NewPassword = "short7c",
        });

        result.Should().BeOfType<BadRequestObjectResult>();
    }

    [Fact]
    public async Task ChangePassword_ShouldUpdateHash_WhenValid()
    {
        await using var db = TestHelpers.CreateDbContext();
        var user = await SeedUserAsync(db, "oldpassword");
        var controller = CreateController(db, user.Id);

        var result = await controller.ChangePassword(new ChangePasswordRequestDto
        {
            CurrentPassword = "oldpassword",
            NewPassword = "newpassword",
        });

        // Нова пара токенів для поточної сесії
        var ok = result.Should().BeOfType<OkObjectResult>().Subject;
        var tokens = ok.Value.Should().BeOfType<AuthTokensResponseDto>().Subject;
        tokens.Token.Should().Be("test-token");
        tokens.RefreshToken.Should().NotBeNullOrWhiteSpace();
        var stored = await db.Users.SingleAsync();
        _hasher.VerifyHashedPassword(stored, stored.PasswordHash, "newpassword")
            .Should().NotBe(PasswordVerificationResult.Failed);
    }

    [Fact]
    public async Task ChangePassword_ShouldRevokeOtherSessions()
    {
        await using var db = TestHelpers.CreateDbContext();
        var user = await SeedUserAsync(db, "oldpassword");
        var refreshTokens = TestHelpers.RefreshTokens(db);
        var otherSession = await refreshTokens.IssueAsync(user);
        var controller = CreateController(db, user.Id);

        await controller.ChangePassword(new ChangePasswordRequestDto
        {
            CurrentPassword = "oldpassword",
            NewPassword = "newpassword",
        });

        (await refreshTokens.RotateAsync(otherSession)).Should().BeNull();
    }

    [Fact]
    public async Task UpdateMe_ShouldUpdateUsername_AndGetMeShouldReturnIt()
    {
        await using var db = TestHelpers.CreateDbContext();
        var user = await SeedUserAsync(db, "password1");
        var controller = CreateController(db, user.Id);

        var update = await controller.UpdateMe(new UpdateProfileRequestDto
        {
            Email = "user@loca.fm",
            City = "Lviv",
            Username = "NewName",
        });
        update.Should().BeOfType<NoContentResult>();

        var me = await controller.GetMe();
        var dto = me.Result.Should().BeOfType<OkObjectResult>().Subject.Value.Should().BeOfType<UserProfileDto>().Subject;
        dto.Username.Should().Be("NewName");
        dto.City.Should().Be("Lviv");
    }

    private async Task<User> SeedUserAsync(Loca.API.Data.ApplicationDbContext db, string password)
    {
        var user = new User { Id = Guid.NewGuid(), Email = "user@loca.fm" };
        user.PasswordHash = _hasher.HashPassword(user, password);
        db.Users.Add(user);
        await db.SaveChangesAsync();
        return user;
    }

    private UsersController CreateController(Loca.API.Data.ApplicationDbContext db, Guid userId) =>
        new(db, new PasswordService(_hasher), Mock.Of<IGeocodingService>(), TestHelpers.RefreshTokens(db), new FakeTokenService())
        {
            ControllerContext = TestHelpers.ContextFor(userId),
        };

    private sealed class FakeTokenService : ITokenService
    {
        public string GenerateToken(User user) => "test-token";
    }
}
