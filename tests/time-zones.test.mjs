import assert from "node:assert/strict";
import test from "node:test";
import { confirmedTimeZone, offers, timeZoneGroups, withDeviceZone } from "../lib/time-zones.ts";

const values = (groups) => groups.flatMap((group) => group.zones.map((zone) => zone.value));

test("the list is UTC, then every zone this runtime knows, by region", () => {
  const groups = timeZoneGroups();
  assert.deepEqual(groups[0], { region: "Universal", zones: [{ value: "UTC", label: "UTC" }] });

  const offered = values(groups);
  const known = Intl.supportedValuesOf("timeZone");
  assert.deepEqual([...offered].sort(), [...new Set(["UTC", ...known])].sort());
  assert.equal(new Set(offered).size, offered.length);

  const regions = groups.slice(1).map((group) => group.region);
  assert.deepEqual(regions, [...regions].sort());
  assert.ok(regions.includes("America") && regions.includes("Europe"));
  for (const { region, zones } of groups.slice(1)) {
    assert.ok(zones.length > 0);
    const labels = zones.map((zone) => zone.label);
    assert.deepEqual(labels, [...labels].sort((a, b) => a.localeCompare(b, "en")));
    for (const zone of zones) assert.ok(zone.value.startsWith(`${region}/`));
  }
});

test("a zone is shown by its place name and sent by its IANA name", () => {
  const groups = timeZoneGroups([
    "Europe/Paris", "America/Los_Angeles", "America/Argentina/Buenos_Aires", "America/Anchorage",
  ]);
  assert.deepEqual(groups, [
    { region: "Universal", zones: [{ value: "UTC", label: "UTC" }] },
    {
      region: "America",
      zones: [
        { value: "America/Anchorage", label: "Anchorage" },
        { value: "America/Argentina/Buenos_Aires", label: "Argentina / Buenos Aires" },
        { value: "America/Los_Angeles", label: "Los Angeles" },
      ],
    },
    { region: "Europe", zones: [{ value: "Europe/Paris", label: "Paris" }] },
  ]);
  // A runtime that lists UTC itself still offers it once, and a zone with no region is not lost.
  assert.deepEqual(values(timeZoneGroups(["GMT", "UTC", "Etc/UTC", "Europe/Paris"])),
    ["UTC", "GMT", "Etc/UTC", "Europe/Paris"]);
});

test("every zone offered is one that redeeming an invite accepts", () => {
  for (const value of values(timeZoneGroups())) {
    assert.equal(typeof confirmedTimeZone(value), "string", value);
  }
});

test("only an IANA zone is confirmed", () => {
  assert.equal(confirmedTimeZone("Europe/London"), "Europe/London");
  assert.equal(confirmedTimeZone("UTC"), "UTC");
  for (const refused of ["", "+01:00", "-08:00", "Not/A_Zone", "Los Angeles", "America/Los_Angeles; DROP"]) {
    assert.equal(confirmedTimeZone(refused), undefined, refused);
  }
});

test("the device's own zone is offered first when the list does not have it", () => {
  const groups = timeZoneGroups(["Asia/Calcutta", "Europe/Paris"]);
  assert.equal(withDeviceZone(groups, "Europe/Paris"), groups);
  assert.equal(withDeviceZone(groups, "UTC"), groups);

  const added = withDeviceZone(groups, "Asia/Kolkata");
  assert.deepEqual(added[0], { region: "This device", zones: [{ value: "Asia/Kolkata", label: "Asia/Kolkata" }] });
  assert.deepEqual(added.slice(1), groups);
  assert.equal(groups.length, 3);

  // What a browser reports is not always a zone the server would take.
  for (const unusable of ["", "+01:00", "-08:00", "Etc/Unknown", "Not/A_Zone", "Los Angeles"]) {
    assert.equal(withDeviceZone(groups, unusable), groups, unusable);
  }
});

test("the form starts on the device's zone only when the list offers it", () => {
  const groups = timeZoneGroups(["Asia/Calcutta", "Europe/Paris"]);
  assert.equal(offers(groups, "Europe/Paris"), true);
  assert.equal(offers(groups, "UTC"), true);
  assert.equal(offers(groups, "Asia/Kolkata"), false);
  assert.equal(offers(withDeviceZone(groups, "Asia/Kolkata"), "Asia/Kolkata"), true);
  // A label, a region and the empty placeholder are not answers.
  for (const other of ["", "Paris", "Europe", "europe/paris"]) assert.equal(offers(groups, other), false, other);
});
