using System.Security.Claims;
using Loca.API.Data;
using Loca.API.Interfaces;
using Loca.API.Services;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;

namespace Loca.API.Tests;

internal static class TestHelpers
{
    public static ApplicationDbContext CreateDbContext()
    {
        var options = new DbContextOptionsBuilder<ApplicationDbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString())
            .Options;

        return new ApplicationDbContext(options);
    }

    public static ITrackDtoMapper CreateMapper(IStorageService storage) =>
        new TrackDtoMapper(storage, NullLogger<TrackDtoMapper>.Instance);

    public static ControllerContext ContextFor(Guid? userId)
    {
        var claims = new List<Claim>();
        if (userId is not null)
            claims.Add(new Claim("userId", userId.Value.ToString()));

        return new ControllerContext
        {
            HttpContext = new DefaultHttpContext
            {
                User = new ClaimsPrincipal(new ClaimsIdentity(claims, "TestAuth")),
            },
        };
    }

    public static RefreshTokenService RefreshTokens(ApplicationDbContext db, TimeProvider? time = null) =>
        new(db, new ConfigurationBuilder().Build(), time ?? TimeProvider.System, NullLogger<RefreshTokenService>.Instance);
}

/// <summary>Годинник, який тест переводить вручну.</summary>
internal sealed class ManualTimeProvider(DateTimeOffset start) : TimeProvider
{
    private DateTimeOffset _now = start;

    public override DateTimeOffset GetUtcNow() => _now;

    public void Advance(TimeSpan by) => _now = _now.Add(by);
}
