using System.Collections.Immutable;
using Azure;
using Azure.Storage.Blobs;
using CareTogether.Resources.Policies;
using Newtonsoft.Json;

namespace CareTogether.TeamAccess;

public sealed record TenantLocation(Guid Id, string Name);

public sealed record Tenant(
    Guid Id,
    string Name,
    ImmutableList<TenantLocation> Locations,
    ImmutableList<string> Roles
)
{
    public TenantLocation? FindLocation(Guid locationId) =>
        Locations.SingleOrDefault(location => location.Id == locationId);
}

/// <summary>
/// Each tenant (organization) is a blob container named with its organization ID, holding its
/// configuration at <c>{Guid.Empty}/Configuration/config.json</c> (see PoliciesResource).
/// </summary>
public sealed class TenantCatalog(BlobServiceClient blobServiceClient)
{
    public async Task<ImmutableList<Tenant>> ListTenantsAsync()
    {
        var organizationIds = new List<Guid>();
        await foreach (var container in blobServiceClient.GetBlobContainersAsync())
        {
            if (
                Guid.TryParse(container.Name, out var organizationId)
                && organizationId != Guid.Empty
            )
                organizationIds.Add(organizationId);
        }

        var tenants = await Task.WhenAll(organizationIds.Select(TryLoadTenantAsync));

        return tenants
            .OfType<Tenant>()
            .OrderBy(tenant => tenant.Name, StringComparer.OrdinalIgnoreCase)
            .ToImmutableList();
    }

    private async Task<Tenant?> TryLoadTenantAsync(Guid organizationId)
    {
        var configBlob = blobServiceClient
            .GetBlobContainerClient(organizationId.ToString())
            .GetBlobClient($"{Guid.Empty}/Configuration/config.json");

        try
        {
            var content = await configBlob.DownloadContentAsync();
            var configuration = JsonConvert.DeserializeObject<OrganizationConfiguration>(
                content.Value.Content.ToString()
            );
            return configuration == null ? null : ToTenant(organizationId, configuration);
        }
        catch (RequestFailedException exception) when (exception.Status == 404)
        {
            return null;
        }
    }

    private static Tenant ToTenant(Guid organizationId, OrganizationConfiguration configuration)
    {
        var locations = configuration
            .Locations.Where(location => location.Id is Guid id && id != Guid.Empty)
            .Select(location => new TenantLocation(location.Id!.Value, location.Name))
            .ToImmutableList();

        var roles = configuration
            .Roles.Select(role => role.RoleName)
            .Prepend(SystemConstants.ORGANIZATION_ADMINISTRATOR)
            .Distinct()
            .ToImmutableList();

        return new Tenant(organizationId, configuration.OrganizationName, locations, roles);
    }
}
