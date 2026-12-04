using System.Security.Claims;

namespace Loca.API.Extensions;

public static class ClaimsPrincipalExtensions
{
    // Ідентифікатор користувача з JWT-claim "userId"; null, якщо користувач анонімний або claim некоректний
    public static Guid? GetUserId(this ClaimsPrincipal? user) =>
        Guid.TryParse(user?.FindFirst("userId")?.Value, out var id) ? id : null;
}
