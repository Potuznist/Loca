using System.Security.Claims;
using FluentAssertions;
using Loca.API.Extensions;

namespace Loca.API.Tests.Extensions;

public sealed class ClaimsPrincipalExtensionsTests
{
    [Fact]
    public void GetUserId_ShouldParseUserIdClaim()
    {
        var id = Guid.NewGuid();
        var user = new ClaimsPrincipal(new ClaimsIdentity(new[] { new Claim("userId", id.ToString()) }));

        user.GetUserId().Should().Be(id);
    }

    [Theory]
    [InlineData(null)]
    [InlineData("not-a-guid")]
    public void GetUserId_ShouldReturnNull_WhenClaimMissingOrInvalid(string? value)
    {
        var claims = value is null ? Array.Empty<Claim>() : new[] { new Claim("userId", value) };
        var user = new ClaimsPrincipal(new ClaimsIdentity(claims));

        user.GetUserId().Should().BeNull();
    }

    [Fact]
    public void GetUserId_ShouldReturnNull_ForNullPrincipal()
    {
        ((ClaimsPrincipal?)null).GetUserId().Should().BeNull();
    }
}
