using System.Collections.Immutable;

namespace CareTogether.TeamAccess;

/// <summary>Resolves --tenant / --location values given by ID or by (part of) a name.</summary>
public static class TenantSelection
{
    public static Tenant Match(ImmutableList<Tenant> tenants, string query) =>
        MatchOne(tenants, query, tenant => tenant.Id, tenant => tenant.Name, "tenant");

    public static ImmutableList<TenantLocation> MatchLocations(
        Tenant tenant,
        IEnumerable<string> queries
    ) =>
        queries
            .SelectMany(query =>
                query.Equals("all", StringComparison.OrdinalIgnoreCase)
                    ? tenant.Locations
                    :
                    [
                        MatchOne(
                            tenant.Locations,
                            query,
                            location => location.Id,
                            location => location.Name,
                            $"location in '{tenant.Name}'"
                        ),
                    ]
            )
            .Distinct()
            .ToImmutableList();

    private static T MatchOne<T>(
        ImmutableList<T> items,
        string query,
        Func<T, Guid> id,
        Func<T, string> name,
        string kind
    )
    {
        if (Guid.TryParse(query, out var queryId))
            return items.SingleOrDefault(item => id(item) == queryId)
                ?? throw new UserFacingException($"No {kind} with ID {queryId}.");

        var exact = items
            .Where(item => string.Equals(name(item), query, StringComparison.OrdinalIgnoreCase))
            .ToList();
        if (exact.Count == 1)
            return exact[0];

        var partial = items
            .Where(item => name(item).Contains(query, StringComparison.OrdinalIgnoreCase))
            .ToList();

        return partial.Count switch
        {
            1 => partial[0],
            0 => throw new UserFacingException($"No {kind} matches '{query}'."),
            _ => throw new UserFacingException(
                $"'{query}' matches several: {string.Join(", ", partial.Select(name))}. Be more specific or use the ID."
            ),
        };
    }
}
