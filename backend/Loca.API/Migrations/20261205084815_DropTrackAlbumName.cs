using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Loca.API.Migrations
{
    /// <inheritdoc />
    // Назва альбому живе лише в Albums.Title; після RelinkSyncedTracksToAlbums колонка дублює її
    public partial class DropTrackAlbumName : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "AlbumName",
                table: "Tracks");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "AlbumName",
                table: "Tracks",
                type: "text",
                nullable: true);

            // Відновлюємо назву з альбому, до якого прив'язаний трек
            migrationBuilder.Sql("""
                UPDATE "Tracks" t SET "AlbumName" = a."Title"
                FROM "Albums" a WHERE a."Id" = t."AlbumId";
                """);
        }
    }
}
