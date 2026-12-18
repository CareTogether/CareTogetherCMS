using System;
using System.Collections.Immutable;
using System.Linq;
using CareTogether.Engines.PolicyEvaluation;
using CareTogether.Resources;
using CareTogether.Resources.Approvals;
using CareTogether.Resources.Directory;
using CareTogether.Resources.Policies;
using Microsoft.IdentityModel.Tokens;
using Microsoft.VisualStudio.TestTools.UnitTesting;
using Timelines;
using H = CareTogether.Core.Test.ApprovalCalculationTests.Helpers;

namespace CareTogether.Core.Test.ApprovalCalculationTests
{
    [TestClass]
    public class CalculateCombinedFamilyApprovalsTest
    {
        private static readonly EffectiveLocationPolicy TestLocationPolicy =
            new EffectiveLocationPolicy(
                ImmutableDictionary<string, ActionRequirement>.Empty,
                ImmutableList<CustomField>.Empty,
                new V1CasePolicy(
                    ImmutableList<RequirementDefinition>.Empty,
                    ImmutableList<CustomField>.Empty,
                    ImmutableList<ArrangementPolicy>.Empty,
                    ImmutableList<FunctionPolicy>.Empty
                ),
                new VolunteerPolicy(
                    ImmutableDictionary<string, VolunteerRolePolicy>.Empty.Add(
                        "Role1",
                        new VolunteerRolePolicy(
                            "Role1",
                            ImmutableList<VolunteerRolePolicyVersion>.Empty.Add(
                                new VolunteerRolePolicyVersion(
                                    "v1",
                                    null,
                                    H.IndividualApprovalRequirements(
                                        (RequirementStage.Application, "AppReq1"),
                                        (RequirementStage.Approval, "ApprovReq1"),
                                        (RequirementStage.Onboarding, "OnboardReq1")
                                    )
                                )
                            )
                        )
                    ),
                    ImmutableDictionary<string, VolunteerFamilyRolePolicy>.Empty.Add(
                        "FamilyRole1",
                        new VolunteerFamilyRolePolicy(
                            "FamilyRole1",
                            ImmutableList<VolunteerFamilyRolePolicyVersion>
                                .Empty.Add(
                                    new VolunteerFamilyRolePolicyVersion(
                                        "v1",
                                        null,
                                        H.FamilyApprovalRequirements(
                                            (
                                                RequirementStage.Application,
                                                "ApplicationReq1",
                                                VolunteerFamilyRequirementScope.OncePerFamily
                                            ),
                                            (
                                                RequirementStage.Application,
                                                "ApplicationReq2",
                                                VolunteerFamilyRequirementScope.OncePerFamily
                                            ),
                                            (
                                                RequirementStage.Approval,
                                                "ApprovalReq1",
                                                VolunteerFamilyRequirementScope.AllAdultsInTheFamily
                                            ),
                                            (
                                                RequirementStage.Approval,
                                                "ApprovalReq2",
                                                VolunteerFamilyRequirementScope.AllAdultsInTheFamily
                                            ),
                                            (
                                                RequirementStage.Onboarding,
                                                "OnboardingReq1",
                                                VolunteerFamilyRequirementScope.AllParticipatingAdultsInTheFamily
                                            ),
                                            (
                                                RequirementStage.Onboarding,
                                                "OnboardingReq2",
                                                VolunteerFamilyRequirementScope.AllParticipatingAdultsInTheFamily
                                            )
                                        )
                                    )
                                )
                                .Add(
                                    new VolunteerFamilyRolePolicyVersion(
                                        "v2",
                                        null,
                                        H.FamilyApprovalRequirements(
                                            (
                                                RequirementStage.Application,
                                                "ApplicationReq1",
                                                VolunteerFamilyRequirementScope.OncePerFamily
                                            ),
                                            (
                                                RequirementStage.Application,
                                                "ApplicationReq2",
                                                VolunteerFamilyRequirementScope.OncePerFamily
                                            ),
                                            (
                                                RequirementStage.Approval,
                                                "ApprovalReqA",
                                                VolunteerFamilyRequirementScope.AllAdultsInTheFamily
                                            ),
                                            (
                                                RequirementStage.Approval,
                                                "ApprovalReqB",
                                                VolunteerFamilyRequirementScope.AllAdultsInTheFamily
                                            ),
                                            (
                                                RequirementStage.Onboarding,
                                                "OnboardingReqA",
                                                VolunteerFamilyRequirementScope.AllParticipatingAdultsInTheFamily
                                            ),
                                            (
                                                RequirementStage.Onboarding,
                                                "OnboardingReqB",
                                                VolunteerFamilyRequirementScope.AllParticipatingAdultsInTheFamily
                                            )
                                        )
                                    )
                                )
                        )
                    )
                )
            );

        private static Family CreateTestFamily()
        {
            var adult1 = new Person(
                H.guid1,
                Active: true,
                "John",
                "Doe",
                Gender.Male,
                new AgeInYears(35, DateTime.Now),
                "Caucasian",
                ImmutableList<Address>.Empty,
                null,
                ImmutableList<PhoneNumber>.Empty,
                null,
                ImmutableList<EmailAddress>.Empty,
                null,
                null,
                null
            );

            var adult2 = new Person(
                H.guid2,
                Active: true,
                "Jane",
                "Doe",
                Gender.Female,
                new AgeInYears(32, DateTime.Now),
                "Caucasian",
                ImmutableList<Address>.Empty,
                null,
                ImmutableList<PhoneNumber>.Empty,
                null,
                ImmutableList<EmailAddress>.Empty,
                null,
                null,
                null
            );

            var familyRelationship1 = new FamilyAdultRelationshipInfo("Husband", true);
            var familyRelationship2 = new FamilyAdultRelationshipInfo("Wife", true);

            return new Family(
                H.guid0,
                Active: true,
                H.guid1,
                ImmutableList<(Person, FamilyAdultRelationshipInfo)>
                    .Empty.Add((adult1, familyRelationship1))
                    .Add((adult2, familyRelationship2)),
                ImmutableList<Person>.Empty,
                ImmutableList<CustodialRelationship>.Empty,
                ImmutableList<UploadedDocumentInfo>.Empty,
                ImmutableList<Guid>.Empty,
                ImmutableList<CompletedCustomFieldInfo>.Empty,
                ImmutableList<Activity>.Empty,
                IsTestFamily: false
            );
        }

        [TestMethod]
        public void ShouldReturnFamilyApprovalStatusWithBothIndividualAndFamilyApprovals()
        {
            var family = CreateTestFamily();

            var completedFamilyRequirements = H.Completed(("FamilyAppReq1", 1));
            var completedIndividualRequirements = H.CompletedIndividualRequirements(
                (H.guid1, "AppReq1", 1)
            );

            var result = ApprovalCalculations.CalculateCombinedFamilyApprovals(
                TestLocationPolicy,
                family,
                completedFamilyRequirements,
                ImmutableList<Resources.ExemptedRequirementInfo>.Empty,
                ImmutableList<RoleRemoval>.Empty,
                completedIndividualRequirements,
                ImmutableDictionary<Guid, ImmutableList<Resources.ExemptedRequirementInfo>>.Empty,
                ImmutableDictionary<Guid, ImmutableList<RoleRemoval>>.Empty
            );

            Assert.IsNotNull(result);
            Assert.IsInstanceOfType(result, typeof(FamilyApprovalStatus));
            Assert.IsNotNull(result.IndividualApprovals);
            Assert.IsNotNull(result.FamilyRoleApprovals);
            Assert.AreEqual(2, result.IndividualApprovals.Count);
        }

        [TestMethod]
        public void OptionalRequirementsAreExposedSeparatelyAfterOnboarding()
        {
            var family = CreateTestFamily();
            var locationPolicy = new EffectiveLocationPolicy(
                ImmutableDictionary<string, ActionRequirement>.Empty,
                ImmutableList<CustomField>.Empty,
                new V1CasePolicy(
                    ImmutableList<RequirementDefinition>.Empty,
                    ImmutableList<CustomField>.Empty,
                    ImmutableList<ArrangementPolicy>.Empty,
                    ImmutableList<FunctionPolicy>.Empty
                ),
                new VolunteerPolicy(
                    ImmutableDictionary<string, VolunteerRolePolicy>.Empty.Add(
                        "Role1",
                        new VolunteerRolePolicy(
                            "Role1",
                            [
                                new VolunteerRolePolicyVersion(
                                    "v1",
                                    null,
                                    H.IndividualApprovalRequirementsWithRequired(
                                        (RequirementStage.Application, "IndividualApplication", true),
                                        (RequirementStage.Approval, "OptionalIndividual", false)
                                    )
                                ),
                            ]
                        )
                    ),
                    ImmutableDictionary<string, VolunteerFamilyRolePolicy>.Empty.Add(
                        "FamilyRole1",
                        new VolunteerFamilyRolePolicy(
                            "FamilyRole1",
                            [
                                new VolunteerFamilyRolePolicyVersion(
                                    "v1",
                                    null,
                                    H.FamilyApprovalRequirementsWithRequired(
                                        (
                                            RequirementStage.Application,
                                            "FamilyApplication",
                                            VolunteerFamilyRequirementScope.OncePerFamily,
                                            true
                                        ),
                                        (
                                            RequirementStage.Approval,
                                            "OptionalFamily",
                                            VolunteerFamilyRequirementScope.OncePerFamily,
                                            false
                                        ),
                                        (
                                            RequirementStage.Approval,
                                            "OptionalAdult",
                                            VolunteerFamilyRequirementScope.AllAdultsInTheFamily,
                                            false
                                        )
                                    )
                                ),
                            ]
                        )
                    )
                )
            );

            var result = ApprovalCalculations.CalculateCombinedFamilyApprovals(
                locationPolicy,
                family,
                H.Completed(("FamilyApplication", 1)),
                ImmutableList<Resources.ExemptedRequirementInfo>.Empty,
                ImmutableList<RoleRemoval>.Empty,
                H.CompletedIndividualRequirements(
                    (H.guid1, "IndividualApplication", 1),
                    (H.guid2, "IndividualApplication", 1)
                ),
                ImmutableDictionary<Guid, ImmutableList<Resources.ExemptedRequirementInfo>>.Empty,
                ImmutableDictionary<Guid, ImmutableList<RoleRemoval>>.Empty
            );

            Assert.AreEqual(0, result.CurrentMissingFamilyRequirements.Count);
            Assert.AreEqual(0, result.CurrentMissingIndividualRequirements.Count);
            CollectionAssert.AreEqual(
                new[] { "OptionalFamily" },
                result.CurrentMissingOptionalFamilyRequirements.Select(x => x.ActionName).ToArray()
            );
            CollectionAssert.AreEqual(
                new[]
                {
                    "OptionalAdult",
                    "OptionalAdult",
                    "OptionalIndividual",
                    "OptionalIndividual",
                },
                result
                    .CurrentMissingOptionalIndividualRequirements.Select(x => x.ActionName)
                    .OrderBy(x => x)
                    .ToArray()
            );
        }

        [DataTestMethod]
        [DataRow(
            "ApplicationReq1,ApplicationReq2",
            "",
            "",
            "ApprovalReq1,ApprovalReq2,ApprovalReqA,ApprovalReqB"
        )]
        [DataRow(
            "ApplicationReq1,ApplicationReq2",
            "ApprovalReq1",
            "",
            "ApprovalReq2,ApprovalReqA,ApprovalReqB"
        )]
        [DataRow(
            "ApplicationReq1,ApplicationReq2",
            "ApprovalReq1,ApprovalReq2",
            "",
            "OnboardingReq1,OnboardingReq2"
        )]
        [DataRow(
            "ApplicationReq1,ApplicationReq2",
            "ApprovalReq1,ApprovalReq2,OnboardingReq1",
            "",
            "OnboardingReq2"
        )]
        [DataRow(
            "ApplicationReq1,ApplicationReq2",
            "ApprovalReq1,ApprovalReq2,OnboardingReq1,OnboardingReq2",
            "",
            ""
        )]
        public void ShouldCalculateCorrectlyWhenFamilyRole1RequirementIsCompleted(
            string familyRequirementNamesString,
            string individualRequirementNamesString,
            string expectedFamilyLevelMissingRequirementsString,
            string expectedIndividualLevelMissingRequirementsString
        )
        {
            var family = CreateTestFamily();

            var familyRequirementNames = familyRequirementNamesString.Split(',');
            var completedFamilyRequirements = H.Completed(
                familyRequirementNames.Select(name => (name, 1)).ToArray()
            );

            var individualRequirementNames = individualRequirementNamesString.Split(',');
            var completedIndividualRequirements = individualRequirementNames.Any(name =>
                !string.IsNullOrEmpty(name)
            )
                ? H.CompletedIndividualRequirements(
                    individualRequirementNames
                        .Where(name => !string.IsNullOrEmpty(name))
                        .SelectMany(name => new[] { (H.guid1, name, 1), (H.guid2, name, 1) })
                        .ToArray()
                )
                : ImmutableDictionary<
                    Guid,
                    ImmutableList<Resources.CompletedRequirementInfo>
                >.Empty;

            var result = ApprovalCalculations.CalculateCombinedFamilyApprovals(
                locationPolicy: TestLocationPolicy,
                family: family,
                completedFamilyRequirements: completedFamilyRequirements,
                exemptedFamilyRequirements: ImmutableList<Resources.ExemptedRequirementInfo>.Empty,
                familyRoleRemovals: ImmutableList<RoleRemoval>.Empty,
                completedIndividualRequirements: completedIndividualRequirements,
                exemptedIndividualRequirements: ImmutableDictionary<
                    Guid,
                    ImmutableList<Resources.ExemptedRequirementInfo>
                >.Empty,
                individualRoleRemovals: ImmutableDictionary<Guid, ImmutableList<RoleRemoval>>.Empty
            );

            // Basic verification that the calculation completed successfully
            Assert.IsNotNull(result, "Result should not be null");
            Assert.IsNotNull(result.FamilyRoleApprovals, "FamilyRoleApprovals should not be null");
            Assert.IsNotNull(result.IndividualApprovals, "IndividualApprovals should not be null");

            // Verify that both adults have individual approvals calculated
            Assert.AreEqual(
                2,
                result.IndividualApprovals.Count,
                "Should have individual approvals for both adults"
            );
            Assert.IsTrue(
                result.IndividualApprovals.ContainsKey(H.guid1),
                "Should contain approval for first adult"
            );
            Assert.IsTrue(
                result.IndividualApprovals.ContainsKey(H.guid2),
                "Should contain approval for second adult"
            );

            var expectedFamilyLevelMissingRequirements =
                !string.IsNullOrEmpty(expectedFamilyLevelMissingRequirementsString)
                    ? expectedFamilyLevelMissingRequirementsString?.Split(',')
                    : null;
            if (expectedFamilyLevelMissingRequirements?.Count() > 0)
            {
                var actualFamilyMissingRequirements = result
                    .CurrentMissingFamilyRequirements.Select(req => req.ActionName)
                    .Distinct()
                    .ToImmutableList();

                Assert.IsTrue(
                    actualFamilyMissingRequirements.SequenceEqual(
                        expectedFamilyLevelMissingRequirements
                    )
                );
            }

            var expectedIndividualLevelMissingRequirements =
                !string.IsNullOrEmpty(expectedIndividualLevelMissingRequirementsString)
                    ? expectedIndividualLevelMissingRequirementsString?.Split(',')
                    : null;
            if (expectedIndividualLevelMissingRequirements?.Count() > 0)
            {
                var actualIndividualMissingRequirements = result
                    .CurrentMissingIndividualRequirements.Select(req => req.ActionName)
                    .Distinct()
                    .ToImmutableList();

                Assert.IsTrue(
                    actualIndividualMissingRequirements.SequenceEqual(
                        expectedIndividualLevelMissingRequirements
                    )
                );
            }
        }

        [TestMethod]
        public void ExpiredSupersededIndividualRoleShowsActiveVersionApplication()
        {
            var family = CreateTestFamily();
            var locationPolicy = CreateIndividualRenewalPolicy();
            var completedIndividualRequirements = H.CompletedIndividualRequirementsWithExpiry(
                (H.guid1, "LegacyApplication", 1, 10),
                (H.guid1, "LegacyApproval", 1, 10)
            );

            var result = ApprovalCalculations.CalculateCombinedFamilyApprovals(
                locationPolicy: locationPolicy,
                family: family,
                completedFamilyRequirements: ImmutableList<Resources.CompletedRequirementInfo>.Empty,
                exemptedFamilyRequirements: ImmutableList<Resources.ExemptedRequirementInfo>.Empty,
                familyRoleRemovals: ImmutableList<RoleRemoval>.Empty,
                completedIndividualRequirements: completedIndividualRequirements,
                exemptedIndividualRequirements: ImmutableDictionary<
                    Guid,
                    ImmutableList<Resources.ExemptedRequirementInfo>
                >.Empty,
                individualRoleRemovals: ImmutableDictionary<Guid, ImmutableList<RoleRemoval>>.Empty
            );

            var availableApplications = result
                .CurrentAvailableIndividualApplications.Where(x => x.PersonId == H.guid1)
                .Select(x => x.ActionName)
                .ToImmutableList();

            CollectionAssert.AreEqual(
                new[] { "CurrentApplication" },
                availableApplications.ToArray()
            );
            Assert.IsFalse(
                result.CurrentMissingIndividualRequirements.Any(x =>
                    x.PersonId == H.guid1 && x.ActionName == "LegacyApproval"
                )
            );
        }

        [TestMethod]
        public void ProspectiveSupersededIndividualRoleShowsOnlyActiveVersionApplication()
        {
            var family = CreateTestFamily();
            var locationPolicy = CreateIndividualRenewalPolicy();
            var completedIndividualRequirements = H.CompletedIndividualRequirements(
                (H.guid1, "LegacyApplication", 1)
            );

            var result = ApprovalCalculations.CalculateCombinedFamilyApprovals(
                locationPolicy: locationPolicy,
                family: family,
                completedFamilyRequirements: ImmutableList<Resources.CompletedRequirementInfo>.Empty,
                exemptedFamilyRequirements: ImmutableList<Resources.ExemptedRequirementInfo>.Empty,
                familyRoleRemovals: ImmutableList<RoleRemoval>.Empty,
                completedIndividualRequirements: completedIndividualRequirements,
                exemptedIndividualRequirements: ImmutableDictionary<
                    Guid,
                    ImmutableList<Resources.ExemptedRequirementInfo>
                >.Empty,
                individualRoleRemovals: ImmutableDictionary<Guid, ImmutableList<RoleRemoval>>.Empty
            );

            Assert.AreEqual(
                RoleApprovalStatus.Prospective,
                result.IndividualApprovals[H.guid1].ApprovalStatusByRole["Role1"].CurrentStatus
            );
            CollectionAssert.AreEqual(
                new[] { "CurrentApplication" },
                result
                    .CurrentAvailableIndividualApplications.Where(x => x.PersonId == H.guid1)
                    .Select(x => x.ActionName)
                    .ToArray()
            );
            Assert.IsFalse(
                result.CurrentMissingIndividualRequirements.Any(x => x.PersonId == H.guid1)
            );
        }

        [TestMethod]
        public void ExpiredSupersededIndividualRoleShowsActiveVersionMissingApproval()
        {
            var family = CreateTestFamily();
            var locationPolicy = CreateIndividualRenewalPolicy();
            var completedIndividualRequirements = H.CompletedIndividualRequirementsWithExpiry(
                (H.guid1, "LegacyApplication", 1, 10),
                (H.guid1, "LegacyApproval", 1, 10),
                (H.guid1, "CurrentApplication", 11, null)
            );

            var result = ApprovalCalculations.CalculateCombinedFamilyApprovals(
                locationPolicy: locationPolicy,
                family: family,
                completedFamilyRequirements: ImmutableList<Resources.CompletedRequirementInfo>.Empty,
                exemptedFamilyRequirements: ImmutableList<Resources.ExemptedRequirementInfo>.Empty,
                familyRoleRemovals: ImmutableList<RoleRemoval>.Empty,
                completedIndividualRequirements: completedIndividualRequirements,
                exemptedIndividualRequirements: ImmutableDictionary<
                    Guid,
                    ImmutableList<Resources.ExemptedRequirementInfo>
                >.Empty,
                individualRoleRemovals: ImmutableDictionary<Guid, ImmutableList<RoleRemoval>>.Empty
            );

            var missingRequirements = result
                .CurrentMissingIndividualRequirements.Where(x => x.PersonId == H.guid1)
                .Select(x => x.ActionName)
                .ToImmutableList();

            CollectionAssert.AreEqual(new[] { "CurrentApproval" }, missingRequirements.ToArray());
        }

        [TestMethod]
        public void ExpiredSupersededIndividualRoleWithoutActiveVersionShowsNoPrompts()
        {
            var family = CreateTestFamily();
            var locationPolicy = CreateIndividualRenewalPolicy(includeCurrentVersion: false);
            var completedIndividualRequirements = H.CompletedIndividualRequirementsWithExpiry(
                (H.guid1, "LegacyApplication", 1, 10),
                (H.guid1, "LegacyApproval", 1, 10)
            );

            var result = ApprovalCalculations.CalculateCombinedFamilyApprovals(
                locationPolicy: locationPolicy,
                family: family,
                completedFamilyRequirements: ImmutableList<Resources.CompletedRequirementInfo>.Empty,
                exemptedFamilyRequirements: ImmutableList<Resources.ExemptedRequirementInfo>.Empty,
                familyRoleRemovals: ImmutableList<RoleRemoval>.Empty,
                completedIndividualRequirements: completedIndividualRequirements,
                exemptedIndividualRequirements: ImmutableDictionary<
                    Guid,
                    ImmutableList<Resources.ExemptedRequirementInfo>
                >.Empty,
                individualRoleRemovals: ImmutableDictionary<Guid, ImmutableList<RoleRemoval>>.Empty
            );

            Assert.AreEqual(
                RoleApprovalStatus.Expired,
                result.IndividualApprovals[H.guid1].ApprovalStatusByRole["Role1"].CurrentStatus
            );
            Assert.IsFalse(
                result.CurrentAvailableIndividualApplications.Any(x => x.PersonId == H.guid1)
            );
            Assert.IsFalse(
                result.CurrentMissingIndividualRequirements.Any(x => x.PersonId == H.guid1)
            );
        }

        [TestMethod]
        public void OnboardedSupersededIndividualRoleHidesActiveVersionMissingRequirements()
        {
            var family = CreateTestFamily();
            var locationPolicy = CreateIndividualRenewalPolicy();
            var completedIndividualRequirements = H.CompletedIndividualRequirements(
                (H.guid1, "LegacyApplication", 1),
                (H.guid1, "LegacyApproval", 1),
                (H.guid1, "CurrentApplication", 11)
            );

            var result = ApprovalCalculations.CalculateCombinedFamilyApprovals(
                locationPolicy: locationPolicy,
                family: family,
                completedFamilyRequirements: ImmutableList<Resources.CompletedRequirementInfo>.Empty,
                exemptedFamilyRequirements: ImmutableList<Resources.ExemptedRequirementInfo>.Empty,
                familyRoleRemovals: ImmutableList<RoleRemoval>.Empty,
                completedIndividualRequirements: completedIndividualRequirements,
                exemptedIndividualRequirements: ImmutableDictionary<
                    Guid,
                    ImmutableList<Resources.ExemptedRequirementInfo>
                >.Empty,
                individualRoleRemovals: ImmutableDictionary<Guid, ImmutableList<RoleRemoval>>.Empty
            );

            Assert.AreEqual(
                RoleApprovalStatus.Onboarded,
                result.IndividualApprovals[H.guid1].ApprovalStatusByRole["Role1"].CurrentStatus
            );
            Assert.IsFalse(
                result.CurrentMissingIndividualRequirements.Any(x => x.PersonId == H.guid1)
            );
        }

        [TestMethod]
        public void OnboardedSupersededFamilyRoleHidesActiveVersionMissingRequirements()
        {
            var family = CreateTestFamily();
            var locationPolicy = CreateFamilyRenewalPolicy();
            var completedFamilyRequirements = H.Completed(
                ("LegacyApplication", 1),
                ("LegacyApproval", 1),
                ("CurrentApplication", 11)
            );

            var result = ApprovalCalculations.CalculateCombinedFamilyApprovals(
                locationPolicy: locationPolicy,
                family: family,
                completedFamilyRequirements: completedFamilyRequirements,
                exemptedFamilyRequirements: ImmutableList<Resources.ExemptedRequirementInfo>.Empty,
                familyRoleRemovals: ImmutableList<RoleRemoval>.Empty,
                completedIndividualRequirements: ImmutableDictionary<
                    Guid,
                    ImmutableList<Resources.CompletedRequirementInfo>
                >.Empty,
                exemptedIndividualRequirements: ImmutableDictionary<
                    Guid,
                    ImmutableList<Resources.ExemptedRequirementInfo>
                >.Empty,
                individualRoleRemovals: ImmutableDictionary<Guid, ImmutableList<RoleRemoval>>.Empty
            );

            Assert.AreEqual(
                RoleApprovalStatus.Onboarded,
                result.FamilyRoleApprovals["FamilyRole1"].CurrentStatus
            );
            Assert.IsFalse(result.CurrentMissingFamilyRequirements.Any());
            Assert.IsFalse(result.CurrentMissingIndividualRequirements.Any());
        }

        [TestMethod]
        public void ProspectiveSupersededFamilyRoleShowsOnlyActiveVersionApplication()
        {
            var family = CreateTestFamily();
            var locationPolicy = CreateFamilyRenewalPolicy();
            var completedFamilyRequirements = H.Completed(("LegacyApplication", 1));

            var result = ApprovalCalculations.CalculateCombinedFamilyApprovals(
                locationPolicy: locationPolicy,
                family: family,
                completedFamilyRequirements: completedFamilyRequirements,
                exemptedFamilyRequirements: ImmutableList<Resources.ExemptedRequirementInfo>.Empty,
                familyRoleRemovals: ImmutableList<RoleRemoval>.Empty,
                completedIndividualRequirements: ImmutableDictionary<
                    Guid,
                    ImmutableList<Resources.CompletedRequirementInfo>
                >.Empty,
                exemptedIndividualRequirements: ImmutableDictionary<
                    Guid,
                    ImmutableList<Resources.ExemptedRequirementInfo>
                >.Empty,
                individualRoleRemovals: ImmutableDictionary<Guid, ImmutableList<RoleRemoval>>.Empty
            );

            Assert.AreEqual(
                RoleApprovalStatus.Prospective,
                result.FamilyRoleApprovals["FamilyRole1"].CurrentStatus
            );
            CollectionAssert.AreEqual(
                new[] { "CurrentApplication" },
                result.CurrentAvailableFamilyApplications.ToArray()
            );
            Assert.IsFalse(result.CurrentMissingFamilyRequirements.Any());
            Assert.IsFalse(result.CurrentMissingIndividualRequirements.Any());
        }

        [TestMethod]
        public void ExpiredSupersededFamilyRoleShowsActiveVersionMissingRequirements()
        {
            var family = CreateTestFamily();
            var locationPolicy = CreateFamilyRenewalPolicy();
            var completedFamilyRequirements = H.CompletedWithExpiry(
                ("LegacyApplication", 1, 10),
                ("LegacyApproval", 1, 10),
                ("CurrentApplication", 11, null)
            );

            var result = ApprovalCalculations.CalculateCombinedFamilyApprovals(
                locationPolicy: locationPolicy,
                family: family,
                completedFamilyRequirements: completedFamilyRequirements,
                exemptedFamilyRequirements: ImmutableList<Resources.ExemptedRequirementInfo>.Empty,
                familyRoleRemovals: ImmutableList<RoleRemoval>.Empty,
                completedIndividualRequirements: ImmutableDictionary<
                    Guid,
                    ImmutableList<Resources.CompletedRequirementInfo>
                >.Empty,
                exemptedIndividualRequirements: ImmutableDictionary<
                    Guid,
                    ImmutableList<Resources.ExemptedRequirementInfo>
                >.Empty,
                individualRoleRemovals: ImmutableDictionary<Guid, ImmutableList<RoleRemoval>>.Empty
            );

            Assert.AreEqual(
                RoleApprovalStatus.Expired,
                result.FamilyRoleApprovals["FamilyRole1"].CurrentStatus
            );
            CollectionAssert.AreEqual(
                new[] { "CurrentFamilyApproval" },
                result
                    .CurrentMissingFamilyRequirements.Select(x => x.ActionName)
                    .Distinct()
                    .ToArray()
            );
            CollectionAssert.AreEquivalent(
                new[] { "CurrentAdultApproval" },
                result
                    .CurrentMissingIndividualRequirements.Select(x => x.ActionName)
                    .Distinct()
                    .ToArray()
            );
        }

        [TestMethod]
        public void ExpiredSupersededFamilyRoleWithoutActiveVersionShowsNoPrompts()
        {
            var family = CreateTestFamily();
            var locationPolicy = CreateFamilyRenewalPolicy(includeCurrentVersion: false);
            var completedFamilyRequirements = H.CompletedWithExpiry(
                ("LegacyApplication", 1, 10),
                ("LegacyApproval", 1, 10)
            );

            var result = ApprovalCalculations.CalculateCombinedFamilyApprovals(
                locationPolicy: locationPolicy,
                family: family,
                completedFamilyRequirements: completedFamilyRequirements,
                exemptedFamilyRequirements: ImmutableList<Resources.ExemptedRequirementInfo>.Empty,
                familyRoleRemovals: ImmutableList<RoleRemoval>.Empty,
                completedIndividualRequirements: ImmutableDictionary<
                    Guid,
                    ImmutableList<Resources.CompletedRequirementInfo>
                >.Empty,
                exemptedIndividualRequirements: ImmutableDictionary<
                    Guid,
                    ImmutableList<Resources.ExemptedRequirementInfo>
                >.Empty,
                individualRoleRemovals: ImmutableDictionary<Guid, ImmutableList<RoleRemoval>>.Empty
            );

            Assert.AreEqual(
                RoleApprovalStatus.Expired,
                result.FamilyRoleApprovals["FamilyRole1"].CurrentStatus
            );
            Assert.IsFalse(result.CurrentAvailableFamilyApplications.Any());
            Assert.IsFalse(result.CurrentMissingFamilyRequirements.Any());
            Assert.IsFalse(result.CurrentMissingIndividualRequirements.Any());
        }

        private static EffectiveLocationPolicy CreateIndividualRenewalPolicy(
            bool includeCurrentVersion = true
        )
        {
            var versions = ImmutableList<VolunteerRolePolicyVersion>.Empty.Add(
                new VolunteerRolePolicyVersion(
                    "legacy",
                    DateTime.UtcNow.AddDays(-1),
                    H.IndividualApprovalRequirements(
                        (RequirementStage.Application, "LegacyApplication"),
                        (RequirementStage.Approval, "LegacyApproval")
                    )
                )
            );

            if (includeCurrentVersion)
            {
                versions = versions.Add(
                    new VolunteerRolePolicyVersion(
                        "current",
                        SupersededAtUtc: null,
                        Requirements: H.IndividualApprovalRequirements(
                            (RequirementStage.Application, "CurrentApplication"),
                            (RequirementStage.Approval, "CurrentApproval")
                        )
                    )
                );
            }

            return new(
                ImmutableDictionary<string, ActionRequirement>.Empty,
                ImmutableList<CustomField>.Empty,
                new V1CasePolicy(
                    ImmutableList<RequirementDefinition>.Empty,
                    ImmutableList<CustomField>.Empty,
                    ImmutableList<ArrangementPolicy>.Empty,
                    ImmutableList<FunctionPolicy>.Empty
                ),
                new VolunteerPolicy(
                    ImmutableDictionary<string, VolunteerRolePolicy>.Empty.Add(
                        "Role1",
                        new VolunteerRolePolicy("Role1", versions)
                    ),
                    ImmutableDictionary<string, VolunteerFamilyRolePolicy>.Empty
                )
            );
        }

        private static EffectiveLocationPolicy CreateFamilyRenewalPolicy(
            bool includeCurrentVersion = true
        )
        {
            var versions = ImmutableList<VolunteerFamilyRolePolicyVersion>.Empty.Add(
                new VolunteerFamilyRolePolicyVersion(
                    "legacy",
                    DateTime.UtcNow.AddDays(-1),
                    H.FamilyApprovalRequirements(
                        (
                            RequirementStage.Application,
                            "LegacyApplication",
                            VolunteerFamilyRequirementScope.OncePerFamily
                        ),
                        (
                            RequirementStage.Approval,
                            "LegacyApproval",
                            VolunteerFamilyRequirementScope.OncePerFamily
                        )
                    )
                )
            );

            if (includeCurrentVersion)
            {
                versions = versions.Add(
                    new VolunteerFamilyRolePolicyVersion(
                        "current",
                        SupersededAtUtc: null,
                        Requirements: H.FamilyApprovalRequirements(
                            (
                                RequirementStage.Application,
                                "CurrentApplication",
                                VolunteerFamilyRequirementScope.OncePerFamily
                            ),
                            (
                                RequirementStage.Approval,
                                "CurrentFamilyApproval",
                                VolunteerFamilyRequirementScope.OncePerFamily
                            ),
                            (
                                RequirementStage.Approval,
                                "CurrentAdultApproval",
                                VolunteerFamilyRequirementScope.AllAdultsInTheFamily
                            )
                        )
                    )
                );
            }

            return new(
                ImmutableDictionary<string, ActionRequirement>.Empty,
                ImmutableList<CustomField>.Empty,
                new V1CasePolicy(
                    ImmutableList<RequirementDefinition>.Empty,
                    ImmutableList<CustomField>.Empty,
                    ImmutableList<ArrangementPolicy>.Empty,
                    ImmutableList<FunctionPolicy>.Empty
                ),
                new VolunteerPolicy(
                    ImmutableDictionary<string, VolunteerRolePolicy>.Empty,
                    ImmutableDictionary<string, VolunteerFamilyRolePolicy>.Empty.Add(
                        "FamilyRole1",
                        new VolunteerFamilyRolePolicy("FamilyRole1", versions)
                    )
                )
            );
        }
    }
}
