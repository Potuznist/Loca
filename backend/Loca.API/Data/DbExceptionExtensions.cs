using Microsoft.EntityFrameworkCore;
using Npgsql;

namespace Loca.API.Data;

public static class DbExceptionExtensions
{
    // 23505 — порушення унікального обмеження в PostgreSQL (наприклад, два одночасні запити вставляють той самий рядок)
    public static bool IsUniqueViolation(this DbUpdateException ex) =>
        ex.InnerException is PostgresException { SqlState: PostgresErrorCodes.UniqueViolation };
}
