using System.Linq;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Http;
using Microsoft.FeatureManagement.FeatureFilters;

namespace CareTogether.Api
{
    public sealed class UserTargetingContextAccessor : ITargetingContextAccessor
    {
        private const string TargetingContextLookup = "TargetingContextAccessor.TargetingContext";

        private readonly IHttpContextAccessor httpContextAccessor;

        public UserTargetingContextAccessor(IHttpContextAccessor httpContextAccessor)
        {
            this.httpContextAccessor = httpContextAccessor;
        }

        public ValueTask<TargetingContext> GetContextAsync()
        {
            // Use the HttpContext to cache the result of this lookup
            var httpContext = httpContextAccessor.HttpContext!;
            if (httpContext.Items.TryGetValue(TargetingContextLookup, out var value))
                return ValueTask.FromResult((TargetingContext)value!);

            var targetingContext = new TargetingContext
            {
                UserId = httpContext.User.UserId().ToString("D"),
                Groups = new[]
                {
                    RouteValueOrClaim(httpContext, "organizationId", Claims.OrganizationId),
                    RouteValueOrClaim(httpContext, "locationId", Claims.LocationId),
                }
                    .OfType<string>()
                    .ToArray(),
            };

            httpContext.Items[TargetingContextLookup] = targetingContext;

            return ValueTask.FromResult(targetingContext);
        }

        // A user can be linked to several organizations, so the organization and location in the
        // request's route are the ones the request is about. Requests without them fall back to the
        // user's first (lowest ID) organization and location claims.
        private static string? RouteValueOrClaim(
            HttpContext httpContext,
            string routeKey,
            string claimType
        ) =>
            httpContext.Request.RouteValues.TryGetValue(routeKey, out var routeValue)
            && routeValue?.ToString() is { Length: > 0 } routeText
                ? routeText
                : httpContext.User.FindFirst(claimType)?.Value;
    }
}
