import assert from "node:assert/strict";
import { test } from "node:test";
import { getProfileRain } from "../src/lib/waterProfileRain.js";

const anchor = { lat: 13.85806, lng: 100.58656 };
const now = Date.parse("2026-12-03T15:55:00Z");
const minute = 60_000;

function gauge(overrides = {}) {
  return {
    name: "จุดวัด ค.บางบัว",
    agency: "กทม.",
    lat: 13.85796,
    lng: 100.58682,
    hour1: 0,
    measuredAt: now - 15 * minute,
    online: true,
    ...overrides,
  };
}

function report(stations) {
  return { data: { value: { stations } } };
}

test("chooses the nearest eligible rain gauge and uses the newer measurement when distances match", () => {
  const recent = gauge({ hour1: 0.7 });
  const result = getProfileRain(report([
    gauge({ ...anchor, online: false, hour1: 0.9 }),
    gauge({ ...anchor, measuredAt: now - 62 * minute, hour1: 0 }),
    gauge({ measuredAt: now - 55 * minute, hour1: 0 }),
    gauge({ name: "สถานีไกลกว่า", lat: 13.855, hour1: 1.8 }),
    recent,
  ]), anchor, now);

  assert.equal(result.kind, "wet");
  assert.equal(result.station.name, recent.name);
  assert.equal(result.station.agency, recent.agency);
  assert.equal(result.station.hour1, 0.7);
  assert.equal(result.station.measuredAt, recent.measuredAt);
  assert.ok(result.station.distance < 0.04);
});

test("keeps zero rain distinct from unusable readings and does not substitute longer accumulations", () => {
  assert.equal(getProfileRain(report([gauge({ hour1: 0, hour3: 5, hour24: 18 })]), anchor, now).kind, "dry");
  const missing = report([
    gauge({ hour1: null, hour3: 5 }),
    gauge({ hour1: -0.1 }),
    gauge({ measuredAt: now + minute, hour1: 0.5 }),
    gauge({ lat: 14, hour1: 1 }),
  ]);
  assert.deepEqual(getProfileRain(missing, anchor, now), { kind: "unavailable", station: null });
});

test("withholds the weather signal for a pending, failed, restored, or stale response", () => {
  const query = report([gauge({ hour1: 0.5 })]);
  assert.equal(getProfileRain({ isPending: true }, anchor, now).kind, "loading");
  assert.equal(getProfileRain({ ...query, isError: true }, anchor, now).kind, "unavailable");
  assert.equal(getProfileRain({ data: { ...query.data, restored: true } }, anchor, now).kind, "unavailable");
  assert.equal(getProfileRain({ data: { ...query.data, upstreamStale: true } }, anchor, now).kind, "unavailable");
  assert.equal(getProfileRain({ data: { value: { ...query.data.value, summary: { scrapeFailing: true } } } }, anchor, now).kind, "unavailable");
  assert.equal(getProfileRain(query, { lat: null, lng: null }, now).kind, "unavailable");
});
