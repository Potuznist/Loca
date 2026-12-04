using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Loca.API.Migrations
{
    /// <inheritdoc />
    public partial class AddTrackOwner : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<Guid>(
                name: "OwnerId",
                table: "Tracks",
                type: "uuid",
                nullable: true);

            migrationBuilder.CreateIndex(
                name: "IX_Tracks_OwnerId",
                table: "Tracks",
                column: "OwnerId");

            migrationBuilder.AddForeignKey(
                name: "FK_Tracks_Users_OwnerId",
                table: "Tracks",
                column: "OwnerId",
                principalTable: "Users",
                principalColumn: "Id",
                onDelete: ReferentialAction.SetNull);

            // Сід-треки раніше мали фіктивну локацію "LocalSeed" і не потрапляли у стрічку жодного міста
            migrationBuilder.Sql("UPDATE \"Tracks\" SET \"LocationName\" = 'Kyiv' WHERE \"LocationName\" = 'LocalSeed';");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_Tracks_Users_OwnerId",
                table: "Tracks");

            migrationBuilder.DropIndex(
                name: "IX_Tracks_OwnerId",
                table: "Tracks");

            migrationBuilder.DropColumn(
                name: "OwnerId",
                table: "Tracks");
        }
    }
}
