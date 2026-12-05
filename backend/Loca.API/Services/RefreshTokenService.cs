using System.Buffers.Text;
using System.Security.Cryptography;
using System.Text;
using Loca.API.Data;
using Loca.API.Interfaces;
using Loca.API.Models;
using Microsoft.EntityFrameworkCore;

namespace Loca.API.Services;

public sealed class RefreshTokenService : IRefreshTokenService
{
    /// <summary>
    /// Дві вкладки можуть одночасно оновлювати сесію одним токеном. Повтор відкликаного токена в межах
    /// цього вікна — гонка, а не крадіжка: просто відмовляємо (клієнт візьме новий токен з іншої вкладки).
    /// </summary>
    public static readonly TimeSpan ReuseGracePeriod = TimeSpan.FromSeconds(30);

    private readonly ApplicationDbContext _db;
    private readonly TimeProvider _time;
    private readonly ILogger<RefreshTokenService> _logger;
    private readonly TimeSpan _lifetime;

    public RefreshTokenService(
        ApplicationDbContext db,
        IConfiguration configuration,
        TimeProvider time,
        ILogger<RefreshTokenService> logger)
    {
        _db = db;
        _time = time;
        _logger = logger;
        var days = configuration.GetValue<int?>("Jwt:RefreshTokenDays") ?? 30;
        _lifetime = TimeSpan.FromDays(days > 0 ? days : 30);
    }

    public async Task<string> IssueAsync(User user, CancellationToken ct = default)
    {
        var now = Now;

        // Прибираємо прострочені токени користувача, щоб таблиця не росла безкінечно
        var expired = await _db.RefreshTokens
            .Where(t => t.UserId == user.Id && t.ExpiresAt <= now)
            .ToListAsync(ct);
        _db.RefreshTokens.RemoveRange(expired);

        var (raw, hash) = NewToken();
        _db.RefreshTokens.Add(new RefreshToken
        {
            UserId = user.Id,
            TokenHash = hash,
            CreatedAt = now,
            ExpiresAt = now.Add(_lifetime),
        });
        await _db.SaveChangesAsync(ct);
        return raw;
    }

    public async Task<(User User, string RefreshToken)?> RotateAsync(string refreshToken, CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(refreshToken))
            return null;

        var now = Now;
        var hash = Hash(refreshToken);
        var stored = await _db.RefreshTokens
            .Include(t => t.User)
            .FirstOrDefaultAsync(t => t.TokenHash == hash, ct);
        if (stored is null)
            return null;

        if (stored.RevokedAt is { } revokedAt)
        {
            if (now - revokedAt > ReuseGracePeriod)
            {
                // Відкликаний токен прийшов знову — його, ймовірно, вкрали. Завершуємо всі сесії.
                _logger.LogWarning("Reuse of a revoked refresh token for user {UserId}; revoking all sessions", stored.UserId);
                await RevokeAllAsync(stored.UserId, ct);
            }
            return null;
        }

        if (stored.ExpiresAt <= now)
            return null;

        var (raw, newHash) = NewToken();
        stored.RevokedAt = now;
        stored.ReplacedByHash = newHash;
        _db.RefreshTokens.Add(new RefreshToken
        {
            UserId = stored.UserId,
            TokenHash = newHash,
            CreatedAt = now,
            ExpiresAt = now.Add(_lifetime),
        });
        await _db.SaveChangesAsync(ct);
        return (stored.User, raw);
    }

    public async Task RevokeAsync(string refreshToken, CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(refreshToken))
            return;

        var hash = Hash(refreshToken);
        var stored = await _db.RefreshTokens.FirstOrDefaultAsync(t => t.TokenHash == hash, ct);
        if (stored is null || stored.RevokedAt is not null)
            return;

        stored.RevokedAt = Now;
        await _db.SaveChangesAsync(ct);
    }

    public async Task RevokeAllAsync(Guid userId, CancellationToken ct = default)
    {
        var now = Now;
        var active = await _db.RefreshTokens
            .Where(t => t.UserId == userId && t.RevokedAt == null)
            .ToListAsync(ct);
        foreach (var token in active)
            token.RevokedAt = now;
        await _db.SaveChangesAsync(ct);
    }

    private DateTime Now => _time.GetUtcNow().UtcDateTime;

    private static (string Raw, string Hash) NewToken()
    {
        var raw = Base64Url.EncodeToString(RandomNumberGenerator.GetBytes(32));
        return (raw, Hash(raw));
    }

    public static string Hash(string raw) =>
        Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(raw)));
}
