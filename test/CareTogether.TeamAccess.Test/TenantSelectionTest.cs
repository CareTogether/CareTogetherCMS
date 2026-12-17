using CareTogether.TeamAccess;

namespace CareTogether.TeamAccess.Test;

[TestClass]
public class TenantSelectionTest
{
    private static readonly Tenant Alpha = new(
        Guid.NewGuid(),
        "Alpha Families",
        [new(Guid.NewGuid(), "North"), new(Guid.NewGuid(), "South")],
        []
    );
    private static readonly Tenant AlphaTwo = new(Guid.NewGuid(), "Alpha Families Two", [], []);
    private static readonly Tenant Beta = new(Guid.NewGuid(), "Beta", [], []);

    [TestMethod]
    public void MatchesByIdExactNameOrUniquePartialName()
    {
        Assert.AreEqual(Beta, TenantSelection.Match([Alpha, AlphaTwo, Beta], Beta.Id.ToString()));
        Assert.AreEqual(Alpha, TenantSelection.Match([Alpha, AlphaTwo, Beta], "alpha families"));
        Assert.AreEqual(Beta, TenantSelection.Match([Alpha, AlphaTwo, Beta], "bet"));
    }

    [TestMethod]
    public void RejectsAmbiguousAndUnknownNames()
    {
        Assert.ThrowsExactly<UserFacingException>(() =>
            TenantSelection.Match([Alpha, AlphaTwo, Beta], "alpha")
        );
        Assert.ThrowsExactly<UserFacingException>(() =>
            TenantSelection.Match([Alpha, AlphaTwo, Beta], "gamma")
        );
    }

    [TestMethod]
    public void AllSelectsEveryLocation()
    {
        Assert.HasCount(2, TenantSelection.MatchLocations(Alpha, ["all"]));
        Assert.HasCount(1, TenantSelection.MatchLocations(Alpha, ["north", "North"]));
    }
}
