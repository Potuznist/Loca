using Loca.API.Models;

namespace Loca.API.Interfaces;

/// <summary>Видача, ротація і відкликання refresh-токенів.</summary>
public interface IRefreshTokenService
{
    /// <summary>Створює новий refresh-токен для користувача і повертає його сирим (зберігається лише хеш).</summary>
    Task<string> IssueAsync(User user, CancellationToken ct = default);

    /// <summary>
    /// Обмінює дійсний токен на новий (старий відкликається). Null — токен невідомий, прострочений або відкликаний.
    /// Повторне використання вже відкликаного токена (крадіжка) відкликає всі сесії користувача.
    /// </summary>
    Task<(User User, string RefreshToken)?> RotateAsync(string refreshToken, CancellationToken ct = default);

    /// <summary>Відкликає один токен (вихід). Невідомий токен ігнорується.</summary>
    Task RevokeAsync(string refreshToken, CancellationToken ct = default);

    /// <summary>Відкликає всі активні токени користувача (зміна пароля, підозра на крадіжку).</summary>
    Task RevokeAllAsync(Guid userId, CancellationToken ct = default);
}
