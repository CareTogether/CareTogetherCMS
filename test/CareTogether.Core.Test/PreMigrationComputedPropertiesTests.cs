using System;
using System.Linq;
using CareTogether.Resources.Policies;
using Microsoft.VisualStudio.TestTools.UnitTesting;
using Newtonsoft.Json;
using Newtonsoft.Json.Linq;

namespace CareTogether.Core.Test
{
    [TestClass]
    public class PreMigrationComputedPropertiesTests
    {
        private static readonly RecurrencePolicy Once = new OneTimeRecurrencePolicy(TimeSpan.FromDays(1));

        private static readonly string[] VersionCompatibilityNames =
        [
            "RequiredSetupActions_PRE_MIGRATION",
            "RequiredMonitoringActions_PRE_MIGRATION",
            "RequiredCloseoutActionNames_PRE_MIGRATION",
        ];

        private static T RoundTrip<T>(T value) =>
            JsonConvert.DeserializeObject<T>(JsonConvert.SerializeObject(value))!;

        private static V1CasePolicy CasePolicy(bool required) =>
            new(["Legacy intake"], [], [], [], [new("Intake", required)]);

        private static ArrangementPolicyVersion Version(bool required) => new(
            "v1", null, ChildInvolvement.NoChildInvolvement, [],
            ["Legacy"], [new("Legacy", Once)], ["Legacy"],
            [new("Changed", required)], [new(new("Changed", required), Once)], [new("Changed", required)]
        );

        [TestMethod]
        public void IntakeRequirementsAreComputedFromTheirSources()
        {
            var original = CasePolicy(true);
            var edited = original with { IntakeRequirements = [new("Intake", false)] };

            Assert.IsFalse(typeof(V1CasePolicy).GetProperty("IntakeRequirements_PRE_MIGRATION")!.CanWrite);
            CollectionAssert.AreEqual(
                new[] { new RequirementDefinition("Legacy intake", true), new("Intake", false) },
                RoundTrip(edited).IntakeRequirements_PRE_MIGRATION.ToArray()
            );
            Assert.IsTrue(original.IntakeRequirements_PRE_MIGRATION.Last().IsRequired);
        }

        [TestMethod]
        public void StaleStoredIntakeRequirementsAreIgnored()
        {
            var json = JObject.FromObject(CasePolicy(false));
            json["IntakeRequirements_PRE_MIGRATION"] = JObject.FromObject(CasePolicy(true))["IntakeRequirements_PRE_MIGRATION"]!.DeepClone();

            var loaded = json.ToObject<V1CasePolicy>()!;

            Assert.IsFalse(loaded.IntakeRequirements_PRE_MIGRATION.Last().IsRequired);
        }

        [TestMethod]
        public void ArrangementPolicyVersionRequirementsAreComputedFromTheirSources()
        {
            var edited = Version(true) with
            {
                RequiredSetupActions = [new("Changed", false)],
                RequiredMonitoringActionsNew = [new(new("Changed", false), Once)],
                RequiredCloseoutActions = [new("Changed", false)],
            };

            foreach (var name in VersionCompatibilityNames)
                Assert.IsFalse(typeof(ArrangementPolicyVersion).GetProperty(name)!.CanWrite);
            Assert.AreEqual(JToken.FromObject(Version(false)).ToString(), JToken.FromObject(RoundTrip(edited)).ToString());
        }

        [TestMethod]
        public void StaleStoredArrangementPolicyVersionRequirementsAreIgnored()
        {
            var expected = Version(false);
            var stale = JObject.FromObject(Version(true));
            var json = JObject.FromObject(expected);
            foreach (var name in VersionCompatibilityNames) json[name] = stale[name]!.DeepClone();

            var loaded = json.ToObject<ArrangementPolicyVersion>()!;

            Assert.IsTrue(JToken.DeepEquals(JToken.FromObject(expected), JToken.FromObject(loaded)));
        }
    }
}
