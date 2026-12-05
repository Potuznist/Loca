using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Loca.API.Migrations
{
    /// <inheritdoc />
    public partial class AddUniqueEmailAndStorageKeyIndexes : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            // Унікальний IX_Users_Email уже створює міграція AddAuthAndMusicCore, але його не було
            // в моделі (snapshot). Тепер індекс описано в моделі; тут лише страхуємося на випадок,
            // якщо в чиїйсь БД його немає.
            migrationBuilder.Sql("""CREATE UNIQUE INDEX IF NOT EXISTS "IX_Users_Email" ON "Users" ("Email");""");

            migrationBuilder.CreateIndex(
                name: "IX_Tracks_StorageFileKey",
                table: "Tracks",
                column: "StorageFileKey",
                unique: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            // IX_Users_Email належить міграції AddAuthAndMusicCore — не видаляємо його тут
            migrationBuilder.DropIndex(
                name: "IX_Tracks_StorageFileKey",
                table: "Tracks");
        }
    }
}
