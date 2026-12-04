using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Loca.API.Migrations
{
    /// <inheritdoc />
    public partial class FixCoverImageNullability : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            // Схема БД розійшлася з моделлю: у старих базах обкладинки були NOT NULL,
            // через що не можна було зберегти трек/альбом без обкладинки. DROP NOT NULL ідемпотентний.
            migrationBuilder.Sql("ALTER TABLE \"Albums\" ALTER COLUMN \"CoverImageUrl\" DROP NOT NULL;");
            migrationBuilder.Sql("ALTER TABLE \"Tracks\" ALTER COLUMN \"CoverImageUrl\" DROP NOT NULL;");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            // Повернення NOT NULL неможливе без втрати даних — нічого не робимо
        }
    }
}
