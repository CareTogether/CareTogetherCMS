using System.Collections.Immutable;
using CareTogether.Resources.Accounts;

namespace CareTogether.TeamAccess;

public abstract record AccessChange(TeamMember Member, Tenant Tenant, TenantLocation Location);

/// <summary>The member has never been in this location: create their person and family, then link.</summary>
public sealed record GrantNewAccess(
    TeamMember Member,
    Tenant Tenant,
    TenantLocation Location,
    ImmutableList<string> Roles
) : AccessChange(Member, Tenant, Location);

/// <summary>The member is already linked to a person in this location: only their roles change.</summary>
public sealed record SetRoles(
    TeamMember Member,
    Tenant Tenant,
    TenantLocation Location,
    Guid PersonId,
    ImmutableList<string> CurrentRoles,
    ImmutableList<string> NewRoles
) : AccessChange(Member, Tenant, Location);

public sealed record NoChange(
    TeamMember Member,
    Tenant Tenant,
    TenantLocation Location,
    string Reason
) : AccessChange(Member, Tenant, Location);

/// <summary>
/// Decides, without touching storage, what each member needs in each location.
/// </summary>
public static class AccessPlanner
{
    public static ImmutableList<AccessChange> PlanAdd(
        Tenant tenant,
        IEnumerable<TenantLocation> locations,
        IEnumerable<(TeamMember Member, Account? Account)> members,
        ImmutableList<string> roles
    ) =>
        Plan(
            tenant,
            locations,
            members,
            (member, location, existing) =>
            {
                if (existing == null)
                    return new GrantNewAccess(member, tenant, location, roles);

                if (SameRoles(existing.Roles, roles))
                    return new NoChange(
                        member,
                        tenant,
                        location,
                        $"already has {FormatRoles(roles)}"
                    );

                return new SetRoles(
                    member,
                    tenant,
                    location,
                    existing.PersonId,
                    existing.Roles,
                    roles
                );
            }
        );

    public static ImmutableList<AccessChange> PlanRemove(
        Tenant tenant,
        IEnumerable<TenantLocation> locations,
        IEnumerable<(TeamMember Member, Account? Account)> members
    ) =>
        Plan(
            tenant,
            locations,
            members,
            (member, location, existing) =>
            {
                if (existing == null)
                    return new NoChange(member, tenant, location, "was never added here");

                if (existing.Roles.IsEmpty)
                    return new NoChange(member, tenant, location, "already has no roles");

                return new SetRoles(
                    member,
                    tenant,
                    location,
                    existing.PersonId,
                    existing.Roles,
                    []
                );
            }
        );

    public static AccountLocationAccess? FindLocationAccess(
        Account? account,
        Guid organizationId,
        Guid locationId
    ) =>
        account
            ?.Organizations.Where(organization => organization.OrganizationId == organizationId)
            .SelectMany(organization => organization.Locations)
            .FirstOrDefault(location => location.LocationId == locationId);

    public static string FormatRoles(IEnumerable<string> roles)
    {
        var list = roles.ToList();
        return list.Count == 0 ? "no roles" : string.Join(", ", list);
    }

    private static ImmutableList<AccessChange> Plan(
        Tenant tenant,
        IEnumerable<TenantLocation> locations,
        IEnumerable<(TeamMember Member, Account? Account)> members,
        Func<TeamMember, TenantLocation, AccountLocationAccess?, AccessChange> decide
    ) =>
        members
            .SelectMany(entry =>
                locations.Select(location =>
                    decide(
                        entry.Member,
                        location,
                        FindLocationAccess(entry.Account, tenant.Id, location.Id)
                    )
                )
            )
            .ToImmutableList();

    private static bool SameRoles(IEnumerable<string> left, IEnumerable<string> right) =>
        left.ToHashSet().SetEquals(right);
}
