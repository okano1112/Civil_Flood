import assert from "node:assert/strict";
import test from "node:test";
import { isDaylight } from "../src/lib/daylight.js";

test("Bangkok daylight follows sunrise and sunset as they change throughout the year", () => {
  assert.equal(isDaylight(Date.parse("2026-12-04T06:15:00+07:00")), false);
  assert.equal(isDaylight(Date.parse("2026-12-04T06:45:00+07:00")), true);
  assert.equal(isDaylight(Date.parse("2026-12-04T18:15:00+07:00")), false);

  assert.equal(isDaylight(Date.parse("2026-06-21T06:15:00+07:00")), true);
  assert.equal(isDaylight(Date.parse("2026-06-21T18:15:00+07:00")), true);
});

test("daylight is calculated at the station with Bangkok as the missing-coordinate fallback", () => {
  const bangkokNoon = Date.parse("2026-12-04T05:00:00Z");
  assert.equal(isDaylight(bangkokNoon, { lat: null, lng: null }), true);
  assert.equal(isDaylight(bangkokNoon, { lat: 13.85806, lng: 100.58656 }), true);
  assert.equal(isDaylight(bangkokNoon, { lat: 13.85806, lng: -79.41344 }), false);
});
