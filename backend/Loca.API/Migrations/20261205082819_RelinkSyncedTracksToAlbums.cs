using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Loca.API.Migrations
{
    /// <summary>
    /// Раніше імпорт із бакета клав усі треки в один альбом «Synced Tracks / Loca Import».
    /// Тепер альбоми віддаються за справжнім Id, тож розкладаємо ці треки по альбомах
    /// за (AlbumName, ArtistName), як у сід-даних, і прибираємо порожній службовий альбом.
    /// </summary>
    public partial class RelinkSyncedTracksToAlbums : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql("""
                DO $$
                DECLARE sync_id uuid;
                BEGIN
                    SELECT "Id" INTO sync_id
                    FROM "Albums"
                    WHERE "Title" = 'Synced Tracks' AND "ArtistName" = 'Loca Import'
                    LIMIT 1;

                    IF sync_id IS NULL THEN
                        RETURN;
                    END IF;

                    INSERT INTO "Albums" ("Id", "Title", "ArtistName", "CoverImageUrl", "ReleaseDate")
                    SELECT gen_random_uuid(), g.title, g.artist, g.cover, now()
                    FROM (
                        SELECT COALESCE(NULLIF(btrim(t."AlbumName"), ''), 'Unknown Album') AS title,
                               t."ArtistName" AS artist,
                               MIN(t."CoverImageUrl") AS cover
                        FROM "Tracks" t
                        WHERE t."AlbumId" = sync_id
                        GROUP BY 1, 2
                    ) g
                    WHERE NOT EXISTS (
                        SELECT 1 FROM "Albums" a
                        WHERE a."Title" = g.title AND a."ArtistName" = g.artist AND a."Id" <> sync_id
                    );

                    UPDATE "Tracks" t
                    SET "AlbumId" = (
                        SELECT a."Id" FROM "Albums" a
                        WHERE a."Title" = COALESCE(NULLIF(btrim(t."AlbumName"), ''), 'Unknown Album')
                          AND a."ArtistName" = t."ArtistName"
                          AND a."Id" <> sync_id
                        ORDER BY a."ReleaseDate"
                        LIMIT 1
                    )
                    WHERE t."AlbumId" = sync_id;

                    DELETE FROM "Albums" a
                    WHERE a."Id" = sync_id
                      AND NOT EXISTS (SELECT 1 FROM "Tracks" t WHERE t."AlbumId" = sync_id);
                END $$;
                """);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            // Дані не повертаємо: службовий альбом більше не використовується
        }
    }
}
