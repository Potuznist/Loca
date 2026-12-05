using Loca.API.Models;

namespace Loca.API.Interfaces;

public interface IPasswordService
{
    string Hash(User user, string password);

    // true, якщо пароль правильний. Застарілий хеш (BCrypt або старий формат Identity)
    // одразу замінюється в user.PasswordHash — зберегти зміни має викликач
    bool Verify(User user, string password);
}
