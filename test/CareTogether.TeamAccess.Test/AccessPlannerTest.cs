using System.Collections.Immutable;
using CareTogether.Resources.Accounts;
using CareTogether.TeamAccess;

namespace CareTogether.TeamAccess.Test;

[TestClass]
public class AccessPlannerTest
{
    private static readonly TenantLocation Atlantis = new(Guid.NewGuid(), "Atlantis");
    private static readonly TenantLocation ElDorado = new(Guid.NewGuid(), "El Dorado");
    private static readonly Tenant Tenant = new(
        Guid.NewGuid(),
        "Test Org",
        [Atlantis, ElDorado],
        [SystemConstants.ORGANIZATION_ADMINISTRATOR, "Volunteer"]
    );
    private static readonly TeamMember Member = new(
        "alex",
        "Alex",
        "Tester",
        "alex@example.test",
        Guid.NewGuid()
    );
    private static readonly ImmutableList<string> Admin =
    [
        SystemConstants.ORGANIZATION_ADMINISTRATOR,
    ];

    private static Account AccountWith(
        TenantLocation location,
        Guid personId,
        ImmutableList<string> roles
    ) =>
        new(
            Member.UserId,
            [
                new AccountOrganizationAccess(
                    Tenant.Id,
                    [new AccountLocationAccess(location.Id, personId, roles)]
                ),
            ]
        );

    [TestMethod]
    public void AddGrantsNewAccessWhereTheMemberHasNoPerson()
    {
        var plan = AccessPlanner.PlanAdd(Tenant, [Atlantis, ElDorado], [(Member, null)], Admin);

        Assert.HasCount(2, plan);
        Assert.IsTrue(
            plan.All(change => change is GrantNewAccess grant && grant.Roles.SequenceEqual(Admin))
        );
    }

    [TestMethod]
    public void AddReusesTheExistingPersonAndOnlyChangesRoles()
    {
        var personId = Guid.NewGuid();
        var account = AccountWith(Atlantis, personId, []);

        var plan = AccessPlanner.PlanAdd(Tenant, [Atlantis], [(Member, account)], Admin);

        var setRoles = (SetRoles)plan.Single();
        Assert.AreEqual(personId, setRoles.PersonId);
        Assert.IsTrue(setRoles.NewRoles.SequenceEqual(Admin));
    }

    [TestMethod]
    public void AddSkipsMembersThatAlreadyHaveTheRoles()
    {
        var account = AccountWith(Atlantis, Guid.NewGuid(), Admin);

        var plan = AccessPlanner.PlanAdd(Tenant, [Atlantis], [(Member, account)], Admin);

        Assert.IsInstanceOfType<NoChange>(plan.Single());
    }

    [TestMethod]
    public void AddOnlyMatchesAccessInTheSameTenantAndLocation()
    {
        var otherTenantAccount = new Account(
            Member.UserId,
            [
                new AccountOrganizationAccess(
                    Guid.NewGuid(),
                    [new AccountLocationAccess(Atlantis.Id, Guid.NewGuid(), Admin)]
                ),
            ]
        );

        var plan = AccessPlanner.PlanAdd(Tenant, [Atlantis], [(Member, otherTenantAccount)], Admin);

        Assert.IsInstanceOfType<GrantNewAccess>(plan.Single());
    }

    [TestMethod]
    public void RemoveClearsRolesButKeepsThePerson()
    {
        var personId = Guid.NewGuid();
        var account = AccountWith(Atlantis, personId, Admin);

        var plan = AccessPlanner.PlanRemove(Tenant, [Atlantis], [(Member, account)]);

        var setRoles = (SetRoles)plan.Single();
        Assert.AreEqual(personId, setRoles.PersonId);
        Assert.IsEmpty(setRoles.NewRoles);
    }

    [TestMethod]
    public void RemoveDoesNothingWhereTheMemberWasNeverAddedOrHasNoRoles()
    {
        var account = AccountWith(Atlantis, Guid.NewGuid(), []);

        var plan = AccessPlanner.PlanRemove(Tenant, [Atlantis, ElDorado], [(Member, account)]);

        Assert.IsTrue(plan.All(change => change is NoChange));
    }
}
