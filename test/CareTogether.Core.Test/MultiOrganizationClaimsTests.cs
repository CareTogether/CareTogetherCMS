using System;
using System.Collections.Immutable;
using System.Linq;
using System.Security.Claims;
using System.Threading.Tasks;
using CareTogether.Api;
using CareTogether.Resources.Accounts;
using Microsoft.AspNetCore.Http;
using Microsoft.VisualStudio.TestTools.UnitTesting;
using Moq;

namespace CareTogether.Core.Test
{
    [TestClass]
    public sealed class MultiOrganizationClaimsTests
    {
        // Organization A sorts after organization B on purpose: the account lists A first,
        // and the claims must not depend on that order.
        private static readonly Guid OrganizationA = Guid.Parse(
            "aaaaaaaa-0000-0000-0000-000000000000"
        );
        private static readonly Guid LocationA = Guid.Parse("aaaaaaaa-0000-0000-0000-000000000001");
        private static readonly Guid PersonA = Guid.Parse("aaaaaaaa-0000-0000-0000-000000000002");

        private static readonly Guid OrganizationB = Guid.Parse(
            "bbbbbbbb-0000-0000-0000-000000000000"
        );
        private static readonly Guid LocationB1 = Guid.Parse(
            "bbbbbbbb-0000-0000-0000-000000000001"
        );
        private static readonly Guid LocationB2 = Guid.Parse(
            "bbbbbbbb-0000-0000-0000-000000000002"
        );
        private static readonly Guid PersonB1 = Guid.Parse("bbbbbbbb-0000-0000-0000-000000000003");
        private static readonly Guid PersonB2 = Guid.Parse("bbbbbbbb-0000-0000-0000-000000000004");

        private static readonly Guid UserId = Guid.Parse("cccccccc-0000-0000-0000-000000000000");

        private static Account TwoOrganizationAccount() =>
            new(
                UserId,
                ImmutableList.Create(
                    new AccountOrganizationAccess(
                        OrganizationB,
                        ImmutableList.Create(
                            new AccountLocationAccess(
                                LocationB2,
                                PersonB2,
                                ImmutableList.Create("Volunteer")
                            ),
                            new AccountLocationAccess(
                                LocationB1,
                                PersonB1,
                                ImmutableList.Create("OrganizationAdministrator")
                            )
                        )
                    ),
                    new AccountOrganizationAccess(
                        OrganizationA,
                        ImmutableList.Create(
                            new AccountLocationAccess(
                                LocationA,
                                PersonA,
                                ImmutableList.Create("Staff")
                            )
                        )
                    )
                )
            );

        private static ClaimsPrincipal AuthenticatedUser() =>
            new(new ClaimsIdentity([new Claim(Claims.UserId, UserId.ToString())], "test"));

        private static async Task<ClaimsPrincipal> TransformAsync(Account? account)
        {
            var accountsResource = new Mock<IAccountsResource>();
            accountsResource.Setup(x => x.TryGetUserAccountAsync(UserId)).ReturnsAsync(account);

            return await new TenantUserClaimsTransformation(accountsResource.Object).TransformAsync(
                AuthenticatedUser()
            );
        }

        [TestMethod]
        public async Task UserLinkedToTwoOrganizationsCanAccessEveryLinkedLocation()
        {
            var principal = await TransformAsync(TwoOrganizationAccount());

            Assert.IsTrue(principal.CanAccess(OrganizationA, LocationA));
            Assert.IsTrue(principal.CanAccess(OrganizationB, LocationB1));
            Assert.IsTrue(principal.CanAccess(OrganizationB, LocationB2));
        }

        [TestMethod]
        public async Task UserCannotAccessLocationsTheyAreNotLinkedTo()
        {
            var principal = await TransformAsync(TwoOrganizationAccount());

            Assert.IsFalse(principal.CanAccess(OrganizationA, LocationB1));
            Assert.IsFalse(principal.CanAccess(OrganizationB, LocationA));
            Assert.IsNull(principal.LocationIdentity(OrganizationA, LocationB1));
        }

        [TestMethod]
        public async Task EachLocationIdentityCarriesItsOwnPersonAndRoles()
        {
            var principal = await TransformAsync(TwoOrganizationAccount());

            Assert.AreEqual(PersonA, principal.PersonId(OrganizationA, LocationA));
            Assert.AreEqual(PersonB1, principal.PersonId(OrganizationB, LocationB1));
            Assert.AreEqual(PersonB2, principal.PersonId(OrganizationB, LocationB2));

            var identityA = principal.LocationIdentity(OrganizationA, LocationA)!;
            var identityB1 = principal.LocationIdentity(OrganizationB, LocationB1)!;

            Assert.IsTrue(identityA.HasClaim(identityA.RoleClaimType, "Staff"));
            Assert.IsFalse(
                identityA.HasClaim(identityA.RoleClaimType, "OrganizationAdministrator")
            );
            Assert.IsTrue(
                identityB1.HasClaim(identityB1.RoleClaimType, "OrganizationAdministrator")
            );
            Assert.IsFalse(identityB1.HasClaim(identityB1.RoleClaimType, "Staff"));
        }

        [TestMethod]
        public async Task FirstOrganizationClaimIsTheLowestOrganizationId()
        {
            var principal = await TransformAsync(TwoOrganizationAccount());

            Assert.AreEqual(
                OrganizationA.ToString(),
                principal.FindFirst(Claims.OrganizationId)!.Value
            );
            Assert.AreEqual(LocationA.ToString(), principal.FindFirst(Claims.LocationId)!.Value);
        }

        [TestMethod]
        public async Task TransformingTwiceDoesNotDuplicateLocationIdentities()
        {
            var accountsResource = new Mock<IAccountsResource>();
            accountsResource
                .Setup(x => x.TryGetUserAccountAsync(UserId))
                .ReturnsAsync(TwoOrganizationAccount());
            var transformation = new TenantUserClaimsTransformation(accountsResource.Object);

            var principal = await transformation.TransformAsync(AuthenticatedUser());
            principal = await transformation.TransformAsync(principal);

            Assert.AreEqual(
                3,
                principal.Identities.Count(identity =>
                    identity.Label == TenantUserClaimsTransformation.LocationIdentityLabel
                )
            );
            Assert.IsTrue(principal.CanAccess(OrganizationB, LocationB1));
        }

        [TestMethod]
        public async Task UserWithoutAccountGetsNoLocationIdentities()
        {
            var principal = await TransformAsync(null);

            Assert.AreEqual(1, principal.Identities.Count());
            Assert.IsNull(principal.FindFirst(Claims.OrganizationId));
        }

        [TestMethod]
        public async Task FeatureTargetingUsesTheRouteOrganizationAndLocation()
        {
            var principal = await TransformAsync(TwoOrganizationAccount());
            var httpContext = new DefaultHttpContext { User = principal };
            httpContext.Request.RouteValues["organizationId"] = OrganizationB.ToString();
            httpContext.Request.RouteValues["locationId"] = LocationB2.ToString();

            var targetingContext = await new UserTargetingContextAccessor(
                new HttpContextAccessor { HttpContext = httpContext }
            ).GetContextAsync();

            CollectionAssert.AreEqual(
                new[] { OrganizationB.ToString(), LocationB2.ToString() },
                targetingContext.Groups.ToArray()
            );
            Assert.AreEqual(UserId.ToString("D"), targetingContext.UserId);
        }

        [TestMethod]
        public async Task FeatureTargetingFallsBackToTheFirstOrganizationWithoutRouteValues()
        {
            var principal = await TransformAsync(TwoOrganizationAccount());
            var httpContext = new DefaultHttpContext { User = principal };

            var targetingContext = await new UserTargetingContextAccessor(
                new HttpContextAccessor { HttpContext = httpContext }
            ).GetContextAsync();

            CollectionAssert.AreEqual(
                new[] { OrganizationA.ToString(), LocationA.ToString() },
                targetingContext.Groups.ToArray()
            );
        }
    }
}
