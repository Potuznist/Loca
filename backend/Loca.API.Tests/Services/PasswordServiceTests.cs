using FluentAssertions;
using Loca.API.Models;
using Loca.API.Services;
using Microsoft.AspNetCore.Identity;
using Microsoft.Extensions.Options;

namespace Loca.API.Tests.Services;

public sealed class PasswordServiceTests
{
    private readonly PasswordService _service = new(new PasswordHasher<User>());

    [Fact]
    public void Verify_ShouldAcceptOwnHash_AndKeepIt()
    {
        var user = new User();
        user.PasswordHash = _service.Hash(user, "Password123!");
        var hash = user.PasswordHash;

        _service.Verify(user, "Password123!").Should().BeTrue();
        user.PasswordHash.Should().Be(hash);
    }

    [Fact]
    public void Verify_ShouldRejectWrongPassword_WithoutChangingHash()
    {
        var user = new User { PasswordHash = BCrypt.Net.BCrypt.HashPassword("Password123!") };
        var hash = user.PasswordHash;

        _service.Verify(user, "wrong-password").Should().BeFalse();
        user.PasswordHash.Should().Be(hash);
    }

    [Fact]
    public void Verify_ShouldUpgradeBcryptHash()
    {
        var user = new User { PasswordHash = BCrypt.Net.BCrypt.HashPassword("Password123!") };

        _service.Verify(user, "Password123!").Should().BeTrue();

        user.PasswordHash.Should().NotStartWith("$2");
        _service.Verify(user, "Password123!").Should().BeTrue();
    }

    [Fact]
    public void Verify_ShouldUpgradeOldIdentityFormat()
    {
        var v2Hasher = new PasswordHasher<User>(Options.Create(new PasswordHasherOptions
        {
            CompatibilityMode = PasswordHasherCompatibilityMode.IdentityV2,
        }));
        var user = new User();
        user.PasswordHash = v2Hasher.HashPassword(user, "Password123!");
        var oldHash = user.PasswordHash;

        _service.Verify(user, "Password123!").Should().BeTrue();

        user.PasswordHash.Should().NotBe(oldHash);
    }

    [Fact]
    public void Verify_ShouldReturnFalse_ForMalformedHash()
    {
        var user = new User { PasswordHash = "not-a-hash" };

        _service.Verify(user, "Password123!").Should().BeFalse();
    }
}
