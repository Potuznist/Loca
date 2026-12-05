using Loca.API.Interfaces;
using Loca.API.Models;
using Microsoft.AspNetCore.Identity;

namespace Loca.API.Services;

public sealed class PasswordService : IPasswordService
{
    private readonly IPasswordHasher<User> _hasher;

    public PasswordService(IPasswordHasher<User> hasher)
    {
        _hasher = hasher;
    }

    public string Hash(User user, string password) => _hasher.HashPassword(user, password);

    public bool Verify(User user, string password)
    {
        // Старі акаунти мають BCrypt-хеші; після вдалого входу переводимо їх на формат Identity
        if (user.PasswordHash.StartsWith("$2", StringComparison.Ordinal))
        {
            if (!BCrypt.Net.BCrypt.Verify(password, user.PasswordHash))
                return false;

            user.PasswordHash = Hash(user, password);
            return true;
        }

        PasswordVerificationResult result;
        try
        {
            result = _hasher.VerifyHashedPassword(user, user.PasswordHash, password);
        }
        catch (FormatException)
        {
            // Пошкоджений або невідомий формат хеша
            return false;
        }

        if (result == PasswordVerificationResult.SuccessRehashNeeded)
            user.PasswordHash = Hash(user, password);

        return result != PasswordVerificationResult.Failed;
    }
}
