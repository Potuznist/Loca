using FluentAssertions;
using Loca.API.Data;
using Loca.API.Models;
using Loca.API.Services;
using Microsoft.EntityFrameworkCore;

namespace Loca.API.Tests.Services;

public sealed class RefreshTokenServiceTests
{
    private static readonly DateTimeOffset Start = new(2026, 1, 1, 12, 0, 0, TimeSpan.Zero);

    private static async Task<User> SeedUserAsync(ApplicationDbContext db)
    {
        var user = new User { Email = "user@example.com", PasswordHash = "hash" };
        db.Users.Add(user);
        await db.SaveChangesAsync();
        return user;
    }

    [Fact]
    public async Task IssueAsync_StoresOnlyTheHash()
    {
        await using var db = TestHelpers.CreateDbContext();
        var user = await SeedUserAsync(db);
        var service = TestHelpers.RefreshTokens(db);

        var raw = await service.IssueAsync(user);

        var stored = await db.RefreshTokens.SingleAsync();
        stored.TokenHash.Should().NotBe(raw).And.HaveLength(64);
        stored.TokenHash.Should().Be(RefreshTokenService.Hash(raw));
        stored.ExpiresAt.Should().BeAfter(stored.CreatedAt.AddDays(29));
    }

    [Fact]
    public async Task RotateAsync_ReturnsNewToken_AndOldOneStopsWorking()
    {
        await using var db = TestHelpers.CreateDbContext();
        var user = await SeedUserAsync(db);
        var service = TestHelpers.RefreshTokens(db);
        var first = await service.IssueAsync(user);

        var rotated = await service.RotateAsync(first);

        rotated.Should().NotBeNull();
        rotated!.Value.User.Id.Should().Be(user.Id);
        rotated.Value.RefreshToken.Should().NotBe(first);
        (await service.RotateAsync(first)).Should().BeNull();
        (await service.RotateAsync(rotated.Value.RefreshToken)).Should().NotBeNull();
    }

    [Fact]
    public async Task RotateAsync_RejectsUnknownAndExpiredTokens()
    {
        await using var db = TestHelpers.CreateDbContext();
        var user = await SeedUserAsync(db);
        var time = new ManualTimeProvider(Start);
        var service = TestHelpers.RefreshTokens(db, time);
        var raw = await service.IssueAsync(user);

        (await service.RotateAsync("not-a-token")).Should().BeNull();
        (await service.RotateAsync("")).Should().BeNull();

        time.Advance(TimeSpan.FromDays(31));
        (await service.RotateAsync(raw)).Should().BeNull();
    }

    [Fact]
    public async Task RotateAsync_ReuseOfRevokedTokenAfterGracePeriod_RevokesAllSessions()
    {
        await using var db = TestHelpers.CreateDbContext();
        var user = await SeedUserAsync(db);
        var time = new ManualTimeProvider(Start);
        var service = TestHelpers.RefreshTokens(db, time);
        var stolen = await service.IssueAsync(user);
        var legit = (await service.RotateAsync(stolen))!.Value.RefreshToken;
        var otherDevice = await service.IssueAsync(user);

        time.Advance(RefreshTokenService.ReuseGracePeriod + TimeSpan.FromSeconds(1));
        (await service.RotateAsync(stolen)).Should().BeNull();

        // Крадіжка — завершено всі сесії, зокрема поточну й інший пристрій
        (await service.RotateAsync(legit)).Should().BeNull();
        (await service.RotateAsync(otherDevice)).Should().BeNull();
    }

    [Fact]
    public async Task RotateAsync_ReuseWithinGracePeriod_DoesNotRevokeOtherSessions()
    {
        // Дві вкладки оновлюють сесію одночасно одним токеном — це гонка, а не крадіжка
        await using var db = TestHelpers.CreateDbContext();
        var user = await SeedUserAsync(db);
        var time = new ManualTimeProvider(Start);
        var service = TestHelpers.RefreshTokens(db, time);
        var shared = await service.IssueAsync(user);
        var winner = (await service.RotateAsync(shared))!.Value.RefreshToken;

        time.Advance(TimeSpan.FromSeconds(2));
        (await service.RotateAsync(shared)).Should().BeNull();

        (await service.RotateAsync(winner)).Should().NotBeNull();
    }

    [Fact]
    public async Task RevokeAsync_LogsOutOneSession()
    {
        await using var db = TestHelpers.CreateDbContext();
        var user = await SeedUserAsync(db);
        var service = TestHelpers.RefreshTokens(db);
        var session = await service.IssueAsync(user);
        var other = await service.IssueAsync(user);

        await service.RevokeAsync(session);
        await service.RevokeAsync("unknown");

        (await service.RotateAsync(session)).Should().BeNull();
        (await service.RotateAsync(other)).Should().NotBeNull();
    }

    [Fact]
    public async Task IssueAsync_RemovesExpiredTokens()
    {
        await using var db = TestHelpers.CreateDbContext();
        var user = await SeedUserAsync(db);
        var time = new ManualTimeProvider(Start);
        var service = TestHelpers.RefreshTokens(db, time);
        await service.IssueAsync(user);

        time.Advance(TimeSpan.FromDays(31));
        await service.IssueAsync(user);

        (await db.RefreshTokens.CountAsync()).Should().Be(1);
    }
}
