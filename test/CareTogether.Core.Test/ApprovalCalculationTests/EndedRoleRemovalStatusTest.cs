using System;
using System.Collections.Immutable;
using System.Linq;
using CareTogether.Engines.PolicyEvaluation;
using CareTogether.Resources.Policies;
using Microsoft.VisualStudio.TestTools.UnitTesting;
using Timelines;

namespace CareTogether.Core.Test.ApprovalCalculationTests
{
    /// <summary>
    /// A role that was removed (e.g., Inactive) before anything was completed under the current
    /// policy version has a status timeline that only contains the removal. Once the removal is
    /// reset, today falls outside every range, so the role has no current status and its
    /// application must be offered again.
    /// </summary>
    [TestClass]
    public class EndedRoleRemovalStatusTest
    {
        private static readonly DateOnly Today = DateOnly.FromDateTime(DateTime.UtcNow);

        private static DateOnlyTimeline<RoleApprovalStatus> EndedInactiveRemoval() =>
            new([
                new DateRange<RoleApprovalStatus>(
                    Today.AddDays(-30),
                    Today.AddDays(-2),
                    RoleApprovalStatus.Inactive
                ),
            ]);

        [TestMethod]
        public void FamilyRole_AfterRemovalEnds_HasNoStatusAndOffersApplication()
        {
            var timeline = EndedInactiveRemoval();
            var roleStatus = new FamilyRoleApprovalStatus(
                timeline,
                [
                    new FamilyRoleVersionApprovalStatus(
                        "Host Family",
                        "v1",
                        SupersededAtUtc: null,
                        timeline,
                        [
                            new FamilyRoleRequirementCompletionStatus(
                                "Host Family Interest Form",
                                RequirementStage.Application,
                                VolunteerFamilyRequirementScope.OncePerFamily,
                                WhenMet: null,
                                StatusDetails: []
                            ),
                        ]
                    ),
                ]
            );

            Assert.IsNull(roleStatus.CurrentStatus);
            Assert.IsNull(roleStatus.RoleVersionApprovals[0].CurrentStatus);
            CollectionAssert.AreEqual(
                new[] { "Host Family Interest Form" },
                roleStatus.CurrentAvailableFamilyApplications.ToArray()
            );
        }

        [TestMethod]
        public void IndividualRole_AfterRemovalEnds_HasNoStatusAndOffersApplication()
        {
            var timeline = EndedInactiveRemoval();
            var roleStatus = new IndividualRoleApprovalStatus(
                timeline,
                [
                    new IndividualRoleVersionApprovalStatus(
                        "Parent Advocate",
                        "v1",
                        SupersededAtUtc: null,
                        timeline,
                        [
                            new IndividualRoleRequirementCompletionStatus(
                                "Parent Advocate Interest Form",
                                RequirementStage.Application,
                                WhenMet: null
                            ),
                        ]
                    ),
                ]
            );

            Assert.IsNull(roleStatus.CurrentStatus);
            Assert.IsNull(roleStatus.RoleVersionApprovals[0].CurrentStatus);
            CollectionAssert.AreEqual(
                new[] { "Parent Advocate Interest Form" },
                roleStatus.CurrentAvailableApplications.ToArray()
            );
        }

        [TestMethod]
        public void FamilyRole_DuringRemoval_KeepsRemovalStatus()
        {
            var timeline = new DateOnlyTimeline<RoleApprovalStatus>([
                new DateRange<RoleApprovalStatus>(
                    Today.AddDays(-30),
                    DateOnly.MaxValue,
                    RoleApprovalStatus.Inactive
                ),
            ]);
            var roleStatus = new FamilyRoleApprovalStatus(timeline, []);

            Assert.AreEqual(RoleApprovalStatus.Inactive, roleStatus.CurrentStatus);
        }
    }
}
