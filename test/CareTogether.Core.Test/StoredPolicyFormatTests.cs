using System.Collections.Immutable;
using System.Linq;
using CareTogether.Resources.Policies;
using Microsoft.VisualStudio.TestTools.UnitTesting;
using Newtonsoft.Json;
using Newtonsoft.Json.Linq;

namespace CareTogether.Core.Test
{
    [TestClass]
    public class StoredPolicyFormatTests
    {
        private const string Recurrence =
            """{"Stages":[{"Delay":"7.00:00:00","MaxOccurrences":null}],"discriminator":"DurationStagesRecurrencePolicy"}""";

        // The shape policies were stored in before the legacy lists were removed: emptied legacy
        // lists, monitoring requirements under "RequiredMonitoringActionsNew", and copies of the
        // computed "_PRE_MIGRATION" properties.
        private const string PreviousFormatArrangement = $$"""
            {
              "ArrangementType": "Hosting",
              "ChildInvolvement": "ChildHousing",
              "ArrangementFunctions": [
                {
                  "FunctionName": "Host Family",
                  "Requirement": "OneOrMore",
                  "EligibleIndividualVolunteerRoles": [],
                  "EligibleVolunteerFamilyRoles": ["Host Family"],
                  "EligiblePeople": [],
                  "Variants": [
                    {
                      "VariantName": "New Host Family",
                      "RequiredSetupActionNames": [],
                      "RequiredMonitoringActions": [],
                      "RequiredCloseoutActionNames": [],
                      "RequiredSetupActions": [{ "ActionName": "Family Meeting", "IsRequired": true }],
                      "RequiredMonitoringActionsNew": [
                        { "Action": { "ActionName": "Safety Visit", "IsRequired": true }, "Recurrence": {{Recurrence}} }
                      ],
                      "RequiredCloseoutActions": null,
                      "RequiredSetupActionNames_PRE_MIGRATION": [{ "ActionName": "Family Meeting", "IsRequired": true }]
                    }
                  ]
                }
              ],
              "RequiredSetupActionNames": [],
              "RequiredMonitoringActions": [],
              "RequiredCloseoutActionNames": [],
              "RequiredSetupActions": [{ "ActionName": "Hosting Consent", "IsRequired": true }],
              "RequiredMonitoringActionsNew": [
                { "Action": { "ActionName": "Supervision", "IsRequired": false }, "Recurrence": {{Recurrence}} }
              ],
              "RequiredCloseoutActions": [{ "ActionName": "Return of Child Form", "IsRequired": true }],
              "SupersededAtUtc": null,
              "PolicyVersions": [
                {
                  "Version": "v1",
                  "SupersededAtUtc": "2024-01-01T00:00:00Z",
                  "ChildInvolvement": "ChildHousing",
                  "ArrangementFunctions": [],
                  "RequiredSetupActionNames": [],
                  "RequiredMonitoringActions": [],
                  "RequiredCloseoutActionNames": [],
                  "RequiredMonitoringActionsNew": [
                    { "Action": { "ActionName": "Old Supervision", "IsRequired": true }, "Recurrence": {{Recurrence}} }
                  ]
                }
              ],
              "RequiredMonitoringActions_PRE_MIGRATION": []
            }
            """;

        [TestMethod]
        public void ReadsMonitoringRequirementsStoredUnderThePreviousKey()
        {
            var arrangement = JsonConvert.DeserializeObject<ArrangementPolicy>(
                PreviousFormatArrangement
            )!;
            var variant = arrangement.ArrangementFunctions[0].Variants[0];
            var version = arrangement.PolicyVersions![0];

            CollectionAssert.AreEqual(
                new[] { "Supervision" },
                arrangement
                    .RequiredMonitoringActions.Select(item => item.Action.ActionName)
                    .ToArray()
            );
            Assert.IsFalse(arrangement.RequiredMonitoringActions[0].Action.IsRequired);
            Assert.IsInstanceOfType<DurationStagesRecurrencePolicy>(
                arrangement.RequiredMonitoringActions[0].Recurrence
            );
            CollectionAssert.AreEqual(
                new[] { "Safety Visit" },
                variant.RequiredMonitoringActions.Select(item => item.Action.ActionName).ToArray()
            );
            CollectionAssert.AreEqual(
                new[] { "Old Supervision" },
                version.RequiredMonitoringActions.Select(item => item.Action.ActionName).ToArray()
            );
        }

        [TestMethod]
        public void ReadsMissingOrNullListsAsEmpty()
        {
            var arrangement = JsonConvert.DeserializeObject<ArrangementPolicy>(
                PreviousFormatArrangement
            )!;
            var variant = arrangement.ArrangementFunctions[0].Variants[0];
            var version = arrangement.PolicyVersions![0];
            var casePolicy = JsonConvert.DeserializeObject<V1CasePolicy>(
                """{"CustomFields":[],"ArrangementPolicies":[],"FunctionPolicies":null}"""
            )!;

            Assert.AreEqual(0, variant.RequiredCloseoutActions.Count);
            Assert.AreEqual(0, version.RequiredSetupActions.Count);
            Assert.AreEqual(0, version.RequiredCloseoutActions.Count);
            Assert.AreEqual(0, casePolicy.IntakeRequirements.Count);
        }

        [TestMethod]
        public void DropsMonitoringEntriesInTheOldFormat()
        {
            var variant = JsonConvert.DeserializeObject<ArrangementFunctionVariant>(
                $$"""
                {
                  "VariantName": "Old",
                  "RequiredMonitoringActions": [{ "ActionName": "Legacy Visit", "Recurrence": {{Recurrence}} }]
                }
                """
            )!;

            Assert.AreEqual(0, variant.RequiredMonitoringActions.Count);
        }

        [TestMethod]
        public void WritesOnlyTheCurrentFormat()
        {
            var arrangement = JsonConvert.DeserializeObject<ArrangementPolicy>(
                PreviousFormatArrangement
            )!;

            var written = JObject.Parse(JsonConvert.SerializeObject(arrangement));
            var propertyNames = written
                .DescendantsAndSelf()
                .OfType<JObject>()
                .SelectMany(item => item.Properties())
                .Select(property => property.Name)
                .ToImmutableHashSet();

            Assert.IsFalse(propertyNames.Contains("RequiredMonitoringActionsNew"));
            Assert.IsFalse(propertyNames.Contains("RequiredSetupActionNames"));
            Assert.IsFalse(propertyNames.Contains("RequiredCloseoutActionNames"));
            Assert.IsFalse(propertyNames.Any(name => name.EndsWith("_PRE_MIGRATION")));
            Assert.AreEqual(
                "Supervision",
                (string?)written["RequiredMonitoringActions"]![0]!["Action"]!["ActionName"]
            );

            var reread = JsonConvert.DeserializeObject<ArrangementPolicy>(written.ToString())!;
            Assert.AreEqual(
                JsonConvert.SerializeObject(arrangement),
                JsonConvert.SerializeObject(reread)
            );
        }
    }
}
