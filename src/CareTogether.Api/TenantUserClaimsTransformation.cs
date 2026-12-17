using System.Collections.Immutable;
using System.Linq;
using System.Security.Claims;
using System.Threading.Tasks;
using CareTogether.Resources.Accounts;
using Microsoft.AspNetCore.Authentication;

namespace CareTogether.Api
{
    public class TenantUserClaimsTransformation : IClaimsTransformation
    {
        public const string LocationIdentityLabel = "User Location Access";

        private readonly IAccountsResource accountsResource;

        public TenantUserClaimsTransformation(IAccountsResource accountsResource)
        {
            this.accountsResource = accountsResource;
        }

        public async Task<ClaimsPrincipal> TransformAsync(ClaimsPrincipal principal)
        {
            // Skip claims transformations if the principal is not a tenant user (e.g., if it is an API key client).
            var userId = principal.UserIdOrDefault();
            if (userId == null)
                return principal;

            // ASP.NET Core may run claims transformations more than once for a request.
            // Location identities must stay unique, because lookups use SingleOrDefault.
            if (principal.Identities.Any(identity => identity.Label == LocationIdentityLabel))
                return principal;

            // Look up the tenant access for the user. Skip claims transformations if the principal does not have
            // an account yet (i.e., hasn't activated any user-to-person links).
            var account = await accountsResource.TryGetUserAccountAsync(userId.Value);
            if (account == null)
                return principal;

            principal.AddIdentities(BuildLocationIdentities(account));

            return principal;
        }

        // To represent the ability for users to have different sets of roles by location,
        // each location of each organization the user is linked to gets its own claims identity,
        // named using a fixed convention ("{organizationId}:{locationId}") for easy lookup later.
        // Organizations and locations are ordered by ID so that the first organization claim on
        // the principal (used as a fallback by feature flag targeting) is stable across restarts.
        public static ImmutableList<ClaimsIdentity> BuildLocationIdentities(Account account) =>
            account
                .Organizations.OrderBy(organization => organization.OrganizationId)
                .SelectMany(organization =>
                    organization
                        .Locations.OrderBy(location => location.LocationId)
                        .Select(location =>
                            BuildLocationIdentity(organization.OrganizationId, location)
                        )
                )
                .ToImmutableList();

        private static ClaimsIdentity BuildLocationIdentity(
            System.Guid organizationId,
            AccountLocationAccess location
        )
        {
            var locationUserIdentity = new ClaimsIdentity($"{organizationId}:{location.LocationId}")
            {
                Label = LocationIdentityLabel,
            };

            locationUserIdentity.AddClaims([
                new(Claims.OrganizationId, organizationId.ToString()),
                new(Claims.LocationId, location.LocationId.ToString()),
                new(Claims.PersonId, location.PersonId.ToString()),
            ]);

            //Note: We can't map the complicated role definitions into simple string-based permission claims,
            //      so instead just map the role names to the location user identity.
            //      The role definitions are known to the AuthorizationEngine service.
            locationUserIdentity.AddClaims(
                location.Roles.Select(roleName => new Claim(
                    locationUserIdentity.RoleClaimType,
                    roleName
                ))
            );

            return locationUserIdentity;
        }
    }
}
