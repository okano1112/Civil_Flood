import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { BMA_WATER_URL, createBmaProvider } from "../server/providers/bma.js";
import { validateWater } from "../server/services/validation.js";
import { createComparison } from "../scripts/compare-water-sources.js";

const now = () => Date.parse("2026-12-07T01:30:06Z");
const measuredAt = "2026-12-07T01:25:00.000Z";
const timestamp = `/Date(${Date.parse(measuredAt)})/`;

// Minimal synthetic records matching the verified field names and nesting.
function bmaFixture(value = -0.25, time = timestamp, connection = 1) {
  return {
    waterStation: [
      { water_station_info: { water_id: 305, water_code: "WL.BBU.02" }, water_level_last: { wl_in: 12 } },
      {
        water_station_info: {
          water_id: 22, water_code: "WL.BBU.01", water_name: "สถานีทดสอบ",
          latitude: 13.85806, longitude: 100.58656, warning: 0.8, critical: 1,
          left_bank: 1, right_bank: 0.8, bed_bank: -1.6,
        },
        water_level_last: { water_id: 22, wl_in: value, site_timestamp: time, wl_out01: -99 },
        water_status_connection: connection,
      },
    ],
  };
}

function successful(payload, cacheControl = "private") {
  return new Response(JSON.stringify(payload), {
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": cacheControl },
  });
}

test("BMA selects the exact station, uses inside water, preserves negative elevations and honors private", async () => {
  const bma = createBmaProvider({ now, request: async (url, options) => {
    assert.equal(url.href, BMA_WATER_URL);
    assert.equal(url.search, "");
    assert.equal(options.method, "GET");
    assert.equal(options.redirect, "error");
    return successful(bmaFixture());
  } });
  const result = await bma.fetchLatest();
  const reading = validateWater(result, now(), "22", "bma");
  assert.deepEqual([
    reading.providerStationId, reading.stationName, reading.latitude, reading.longitude,
    reading.waterLevel, reading.warningLevel, reading.criticalLevel, reading.leftBankLevel, reading.rightBankLevel,
    reading.bankLevel, reading.bedLevel, reading.measuredAt, reading.fetchedAt,
  ], ["WL.BBU.01", "สถานีทดสอบ", 13.85806, 100.58656, -0.25, 0.8, 1, 1, 0.8,
    null, -1.6, measuredAt, new Date(now()).toISOString()]);
  assert.equal(reading.unit, "m");
  assert.equal(reading.verticalDatum, "MSL");
  assert.equal(result.cacheAllowed, false);
  assert.equal(result.cacheUntil, now());
});

test("BMA preserves legitimate zero, rejects sentinel and missing values, and flags disconnection", async () => {
  for (const value of [0, -99, null]) {
    const bma = createBmaProvider({ now, request: async () => successful(bmaFixture(value, timestamp, 0)) });
    const result = await bma.fetchLatest();
    assert.equal(result.upstreamStale, true);
    if (value === 0) assert.equal(validateWater(result, now(), "22", "bma").waterLevel, 0);
    else assert.throws(() => validateWater(result, now(), "22", "bma"), { reason: "invalid_measurement" });
  }
});

test("BMA rejects missing station and validates the observation timestamp", async () => {
  const missing = createBmaProvider({ now, request: async () => successful({ waterStation: [] }) });
  await assert.rejects(() => missing.fetchLatest(), { reason: "missing_station" });
  for (const value of ["wrong", `/Date(${now() + 1000})/`]) {
    const bma = createBmaProvider({ now, request: async () => successful(bmaFixture(0, value)) });
    const result = await bma.fetchLatest();
    assert.throws(() => validateWater(result, now(), "22", "bma"), { reason: "invalid_timestamp" });
  }
});

test("comparison requires compatible measurement definitions and the same observation time", async () => {
  const bma = createBmaProvider({ now, request: async () => successful(bmaFixture(0)) });
  const base = (await bma.fetchLatest()).measurement;
  const comparisonProviders = (overrides = {}) => [bma, {
    id: "popnix",
    fetchLatest: async () => ({ measurement: { ...base, providerStationId: "22", waterLevel: 0.01, ...overrides } }),
  }];
  const pending = await createComparison({ now, providers: comparisonProviders() })();
  assert.equal(pending.comparison.status, "not_comparable");
  assert.equal(pending.comparison.definitionsConfirmed, false);
  assert.equal(pending.comparison.differenceMetres, undefined);

  const aligned = await createComparison({ now, providers: comparisonProviders(), definitionsConfirmed: true })();
  assert.equal(aligned.comparison.status, "within_tolerance");
  assert.equal(aligned.comparison.differenceMetres, 0.01);
  assert.equal(aligned.comparison.bankDifferenceMetres, null);

  const mismatched = await createComparison({
    now, definitionsConfirmed: true, providers: comparisonProviders({ measuredAt: "2026-12-07T01:20:00.000Z" }),
  })();
  assert.equal(mismatched.comparison.status, "not_comparable");
  assert.equal(mismatched.comparison.timestampsMatch, false);
  assert.equal(mismatched.comparison.differenceMetres, undefined);
});

test("comparison stops calling a forbidden BMA provider and respects POPNIX Retry-After", async () => {
  let bmaCalls = 0;
  let popnixCalls = 0;
  let timestamp = now();
  const clock = () => timestamp;
  const providers = [
    createBmaProvider({ now: clock, request: async () => {
      bmaCalls++;
      return new Response(null, { status: 403 });
    } }),
    { id: "popnix", fetchLatest: async () => {
      popnixCalls++;
      throw Object.assign(new Error("HTTP error"), { status: 429, retryAt: clock() + 900_000 });
    } },
  ];
  const sample = createComparison({ now: clock, providers });
  const first = await sample();
  assert.equal(first.bma.status, "blocked");
  assert.equal(first.popnix.status, "failed");
  timestamp += 600_000;
  const second = await sample();
  assert.equal(second.bma.status, "blocked");
  assert.equal(second.popnix.status, "cooldown");
  assert.equal(bmaCalls, 1);
  assert.equal(popnixCalls, 1);
});

test("comparison CLI exits before live requests without the BMA opt-in", () => {
  const script = fileURLToPath(new URL("../scripts/compare-water-sources.js", import.meta.url));
  const result = spawnSync(process.execPath, [script], {
    env: { ...process.env, BMA_DIRECT_ENABLED: "false" }, timeout: 1000, encoding: "utf8",
  });
  assert.equal(result.status, 1);
  assert.equal(result.stdout, "");
  assert.match(result.stderr, /BMA_DIRECT_ENABLED=true/);
});
