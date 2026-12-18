using System.Collections.Immutable;
using CareTogether.Resources.Policies;
using Microsoft.VisualStudio.TestTools.UnitTesting;
using Newtonsoft.Json;
using Newtonsoft.Json.Linq;

namespace CareTogether.Core.Test
{
    [TestClass]
    public class LocationTimeZonesTests
    {
        private static LocationConfiguration Location(string? timeZone) =>
            new(
                System.Guid.NewGuid(),
                "Location",
                ImmutableList<string>.Empty,
                ImmutableList<string>.Empty,
                null,
                ImmutableList<SourcePhoneNumberConfiguration>.Empty,
                null,
                timeZone
            );

        [TestMethod]
        [DataRow("America/New_York")]
        [DataRow("America/Chicago")]
        [DataRow("Pacific/Honolulu")]
        public void AcceptsIanaTimeZoneIds(string timeZoneId)
        {
            Assert.IsTrue(LocationTimeZones.IsValid(timeZoneId));
        }

        [TestMethod]
        [DataRow(null)]
        [DataRow("")]
        [DataRow("Not/A_Zone")]
        [DataRow("Eastern Standard Time")]
        [DataRow("america/new_york")]
        public void RejectsAnythingElse(string? timeZoneId)
        {
            Assert.IsFalse(LocationTimeZones.IsValid(timeZoneId));
        }

        [TestMethod]
        public void ResolvesTheConfiguredTimeZone()
        {
            Assert.AreEqual(
                "America/Chicago",
                LocationTimeZones.Resolve(Location("America/Chicago")).Id
            );
        }

        [TestMethod]
        public void FallsBackToNewYorkWithoutATimeZone()
        {
            Assert.AreEqual("America/New_York", LocationTimeZones.Resolve(Location(null)).Id);
            Assert.AreEqual("America/New_York", LocationTimeZones.Resolve(null).Id);
        }

        [TestMethod]
        [DataRow(
            """{"Id":null,"Name":"L","Ethnicities":[],"AdultFamilyRelationships":[],"SmsSourcePhoneNumbers":[],"timeZone":null}"""
        )]
        [DataRow(
            """{"Id":null,"Name":"L","Ethnicities":[],"AdultFamilyRelationships":[],"SmsSourcePhoneNumbers":[]}"""
        )]
        public void ReadsStoredLocationsWithoutATimeZone(string stored)
        {
            var location = JsonConvert.DeserializeObject<LocationConfiguration>(stored)!;

            Assert.IsNull(location.TimeZone);
        }

        [TestMethod]
        public void StoresTheTimeZoneAsItsId()
        {
            var stored = JObject.Parse(JsonConvert.SerializeObject(Location("America/Chicago")));

            Assert.AreEqual(JTokenType.String, stored["TimeZone"]!.Type);
            Assert.AreEqual("America/Chicago", (string?)stored["TimeZone"]);
            Assert.AreEqual(
                "America/Chicago",
                JsonConvert.DeserializeObject<LocationConfiguration>(stored.ToString())!.TimeZone
            );
        }
    }
}
