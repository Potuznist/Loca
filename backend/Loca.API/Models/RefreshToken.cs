namespace Loca.API.Models
{
    /// <summary>
    /// Refresh-токен сесії. Зберігаємо лише SHA-256 хеш — сирий токен знає тільки клієнт.
    /// Кожен refresh відкликає токен і видає новий (ротація); ланцюжок видно через ReplacedByHash.
    /// </summary>
    public class RefreshToken
    {
        public Guid Id { get; set; }
        public Guid UserId { get; set; }
        public User User { get; set; } = null!;
        public string TokenHash { get; set; } = string.Empty;
        public DateTime CreatedAt { get; set; }
        public DateTime ExpiresAt { get; set; }
        public DateTime? RevokedAt { get; set; }
        public string? ReplacedByHash { get; set; }
    }
}
