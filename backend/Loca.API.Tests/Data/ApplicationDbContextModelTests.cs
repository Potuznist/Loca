using FluentAssertions;
using Loca.API.Models;

namespace Loca.API.Tests.Data;

public class ApplicationDbContextModelTests
{
    [Theory]
    [InlineData(typeof(User), nameof(User.Email))]
    [InlineData(typeof(Track), nameof(Track.StorageFileKey))]
    public void Model_ShouldHaveUniqueIndex(Type entityType, string property)
    {
        using var db = TestHelpers.CreateDbContext();

        var indexes = db.Model.FindEntityType(entityType)!.GetIndexes();

        indexes.Should().Contain(index =>
            index.IsUnique &&
            index.Properties.Count == 1 &&
            index.Properties[0].Name == property);
    }
}
