import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createAppServer } from "../server/app.js";
import { createMonitoringService } from "../server/monitoring.js";
import { createMonitoringApi } from "../server/monitoring-api.js";
import { fetchProviderJson, ProviderError } from "../server/providers/http.js";
import { createPopnixProvider } from "../server/providers/popnix.js";
import { createMonitoringStore } from "../server/services/storage.js";
import { parseObservationTime } from "../server/services/validation.js";
import { WARNING_CM, applyBangBuaPolicy, isRisingAlert } from "../src/lib/bangBua.js";

const start = Date.parse("2026-12-06T10:00:00Z");
const iso = (time) => new Date(time).toISOString();
const cacheHeaders = { "Cache-Control": "public, max-age=60" };
const json = (body, headers = cacheHeaders) => Response.json(body, { headers });

function row(overrides = {}) {
  return { id: 22, name: "สถานีทดสอบ", river: "คลองบางบัว", wl: 0, warn: 0.8, crit: 1,
    bank: 1.2, bed: -0.8, measured_at: "2026-12-06 16:55:00", ...overrides };
}

function alternate(now, changes = {}, onFetch = () => {}) {
  return {
    id: "bma",
    async fetchLatest() {
      onFetch();
      return { cacheAllowed: true, cacheUntil: now() + 60_000, measurement: {
        stationId: "22", providerStationId: "WL.BBU.01", stationName: "สถานี mock",
        waterLevel: -0.24, unit: "m", verticalDatum: "MSL", measuredAt: iso(now() - 60_000),
        fetchedAt: iso(now()), warningLevel: 0.8, criticalLevel: 1, ...changes,
      } };
    },
  };
}

function service(testOptions = {}) {
  return createMonitoringService({ env: { MONITORING_LOG: "off" }, now: () => start, ...testOptions });
}

async function call(api, url, method = "GET", headers = {}) {
  const result = {};
  await api({ url, method, headers }, {
    writeHead(status, outgoingHeaders) {
      Object.assign(result, { status, headers: outgoingHeaders });
      return this;
    },
    end(body) { if (body) result.body = JSON.parse(body); },
  });
  return result;
}

test("POPNIX exact station, Bangkok time, legitimate zero and negative references", async () => {
  const popnix = createPopnixProvider({ now: () => start,
    request: async () => json({ stations: [row({ id: 23, wl: 10 }), row(), row({ id: 12 })] }) });
  const result = await popnix.fetchLatest();
  assert.equal(result.measurement.waterLevel, 0);
  assert.equal(result.measurement.bedLevel, -0.8);
  assert.equal(result.measurement.measuredAt, "2026-12-06T09:55:00.000Z");
  assert.equal(result.measurement.fetchedAt, iso(start));
  assert.equal(result.measurement.bankLevel, 1.2);
  assert.equal(result.measurement.leftBankLevel, null);
  assert.equal(result.cacheUntil, start + 60_000);
});

test("strict timestamp conversion validates the calendar, timezone and Microsoft epoch", () => {
  assert.equal(parseObservationTime("2026-02-30 12:00:00"), null);
  assert.equal(parseObservationTime("2026-12-06 24:00:00"), null);
  assert.equal(parseObservationTime("2026-12-06T17:00:00+07:00"), iso(start));
  assert.equal(parseObservationTime(`/Date(${start}+0700)/`), iso(start));
});

for (const [label, stations] of [
  ["null measurement", [row({ wl: null })]], ["sentinel measurement", [row({ wl: "-99" })]],
  ["invalid timestamp", [row({ measured_at: "2026-02-30 12:00:00" })]],
  ["future timestamp", [row({ measured_at: "2026-12-06 17:00:01" })]],
  ["missing station", [row({ id: 23 })]], ["duplicate station", [row(), row()]],
  ["wrong station identity", [row({ river: "คลองอื่น" })]], ["unexpected structure", undefined],
]) {
  test(`rejects ${label} without substituting zero`, async () => {
    const monitoring = service({ request: async () => json({ stations }) });
    const water = await monitoring.getWater();
    assert.equal(water.dataStatus, "unavailable");
    assert.equal(water.waterLevel, null);
    assert.equal(water.waterStatus, "unknown");
  });
}

for (const [label, makeResponse] of [
  ["403", () => new Response(null, { status: 403 })],
  ["429", () => new Response(null, { status: 429, headers: { "Retry-After": "7200" } })],
  ["500", () => new Response(null, { status: 500 })],
  ["invalid JSON", () => new Response("{", { headers: { "Content-Type": "application/json" } })],
  ["timeout", () => { throw new DOMException("mock", "TimeoutError"); }],
  ["network error", () => { throw new TypeError("mock"); }],
  ["stale observation", () => json({ stations: [row({ measured_at: "2026-12-06 16:35:00" })] })],
]) {
  test(`fails over after ${label} and cools down without immediately retrying`, async () => {
    let requests = 0;
    const monitoring = service({
      env: { MONITORING_LOG: "off", BMA_DIRECT_ENABLED: "true" },
      request: async () => { requests++; return makeResponse(); },
      providerOverrides: { bma: alternate(() => start) },
    });
    const [first, same] = await Promise.all([monitoring.getWater(), monitoring.getWater()]);
    assert.deepEqual(first, same);
    assert.equal(first.source, "bma");
    assert.equal(first.waterLevel, -0.24);
    assert.equal(first.failover, true);
    assert.equal(first.dataStatus, "fresh");
    assert.equal((await monitoring.getWater()).source, "bma");
    assert.equal(requests, 1);
    assert.equal(monitoring.getSystemStatus().providers.popnix.state, "cooldown");
  });
}

test("keeps Retry-After across dashboard categories and allows retry only after deadline", async () => {
  let time = start;
  let requests = 0;
  const monitoring = service({ now: () => time, request: async () => {
    requests++;
    return new Response(null, { status: 429, headers: { "Retry-After": "900" } });
  } });
  assert.equal((await monitoring.getWater()).dataStatus, "unavailable");
  const api = createMonitoringApi(monitoring, () => time);
  assert.equal((await call(api, "/api/water-level/latest")).headers["Retry-After"], "900");
  time += 899_999;
  assert.equal((await monitoring.getRiverResult()).value.dataStatus, "unavailable");
  const dashboard = await call(api, "/api/dashboard");
  assert.equal(dashboard.body.retryAt, iso(start + 900_000));
  assert.equal(dashboard.headers["Retry-After"], "1");
  await monitoring.getWater();
  assert.equal(requests, 1);
  time = start + 900_000;
  await monitoring.getWater();
  assert.equal(requests, 2);
});

test("BMA opt-in and mode are enforced, with unavailable response when both active providers fail", async () => {
  let bmaCalls = 0;
  let popnixCalls = 0;
  const bma = { fetchLatest() { bmaCalls++; throw new ProviderError("timeout"); } };
  const create = (settings) => service({ env: { MONITORING_LOG: "off", ...settings },
    request: async () => { popnixCalls++; return new Response(null, { status: 500 }); }, providerOverrides: { bma } });
  assert.equal((await create({ DATA_SOURCE_MODE: "bma" }).getWater()).dataStatus, "unavailable");
  assert.equal(bmaCalls, 0);
  assert.equal(popnixCalls, 0);
  assert.equal((await create({ DATA_SOURCE_MODE: "bma", BMA_DIRECT_ENABLED: "true" }).getWater()).dataStatus, "unavailable");
  assert.equal(bmaCalls, 1);
  assert.equal(popnixCalls, 0);
  assert.equal((await create({ BMA_DIRECT_ENABLED: "true", PRIMARY_WATER_SOURCE: "bma" }).getWater()).dataStatus, "unavailable");
  assert.equal(bmaCalls, 2);
  assert.equal(popnixCalls, 1);
});

test("BMA HTTP 403 is suspended for at least one hour while POPNIX supplies water", async () => {
  let time = start;
  let bmaCalls = 0;
  const monitoring = service({
    env: { MONITORING_LOG: "off", BMA_DIRECT_ENABLED: "true", PRIMARY_WATER_SOURCE: "bma" },
    now: () => time,
    request: async (url) => {
      if (url.hostname === "weather.bangkok.go.th") {
        bmaCalls++;
        return new Response(null, { status: 403 });
      }
      return json({ stations: [row({ measured_at: iso(time - 60_000) })] });
    },
  });
  assert.equal((await monitoring.getWater()).source, "popnix");
  time = start + 3_599_999;
  assert.equal((await monitoring.getWater()).source, "popnix");
  assert.equal(bmaCalls, 1);
  time += 1;
  assert.equal((await monitoring.getWater()).source, "popnix");
  assert.equal(bmaCalls, 2);
});

test("observation cache HIT/MISS, expiration, single-flight and max stale display age", async () => {
  let time = start;
  let requests = 0;
  const monitoring = service({ now: () => time, request: async () => {
    requests++;
    return requests === 1 ? json({ stations: [row()] }) : new Response(null, { status: 500 });
  } });
  const [first, second] = await Promise.all([monitoring.getWater(), monitoring.getWater()]);
  assert.deepEqual(first, second);
  assert.equal(first.ageSeconds, 300);
  assert.equal(first.waterStatus, "normal");
  assert.equal(requests, 1);
  time += 299_000;
  assert.equal((await monitoring.getWater()).dataStatus, "fresh");
  const { cache } = monitoring.getSystemStatus();
  assert.ok(cache.hit >= 1 && cache.miss >= 1 && cache.joined >= 1);
  time += 1000;
  const stale = await monitoring.getWater();
  assert.equal(requests, 2);
  assert.equal(stale.dataStatus, "stale");
  assert.equal(stale.waterStatus, "unknown");
  assert.equal(stale.fetchedAt, first.fetchedAt);
  assert.equal(stale.ageSeconds, 600);
  time = Date.parse(first.expiresAt);
  const expired = await monitoring.getWater();
  assert.equal(expired.dataStatus, "unavailable");
  assert.equal(expired.waterLevel, null);
  assert.equal(expired.lastSuccessfulAt, first.fetchedAt);
});

test("older preferred measurement never replaces a newer fallback value", async () => {
  let time = start;
  let count = 0;
  const monitoring = service({
    env: { MONITORING_LOG: "off", BMA_DIRECT_ENABLED: "true" },
    now: () => time,
    request: async () => ++count === 1 ? new Response(null, { status: 500 }) : json({ stations: [row()] }),
    providerOverrides: { bma: alternate(() => time, { waterLevel: 0.98 }) },
  });
  const first = await monitoring.getWater();
  time += 16_000;
  const recovered = await monitoring.getWater();
  assert.equal(first.source, "bma");
  assert.equal(recovered.source, "bma");
  assert.equal(recovered.measuredAt, first.measuredAt);
  assert.equal(recovered.waterStatus, "critical");
  assert.equal(recovered.providerCriticalLevel, 1);
  assert.equal(count, 2);
});

test("Bang Bua uses local thresholds, retains source references and releases critical exactly at 0.75", async () => {
  let time = start;
  let level;
  const monitoring = service({ now: () => time, request: async url => {
    assert.match(url.pathname, /overview/);
    return json({ stations: [row({ wl: level, measured_at: iso(time) })] });
  } });
  let previous = "normal";
  for (const [value, band, rising] of [
    [(WARNING_CM - 1) / 100, "normal", false], [WARNING_CM / 100, "warning", true],
    [0.799, "warning", false], [0.80, "critical", true], [0.751, "critical", false],
    [0.75, "warning", false], [0.79, "warning", false], [0.8, "critical", true],
  ]) {
    level = value;
    const reading = await monitoring.getWater();
    assert.equal(reading.providerWarningLevel, 0.8);
    assert.equal(reading.providerCriticalLevel, 1);
    assert.equal(reading.warningLevel, WARNING_CM / 100);
    assert.equal(reading.criticalLevel, 0.8);
    assert.equal(reading.criticalReleaseLevel, 0.75);
    assert.equal(reading.waterStatus, band);
    assert.equal(reading.previousWaterStatus, previous);
    assert.equal(isRisingAlert(previous, band), rising);
    assert.deepEqual(await monitoring.getWater(), reading);
    previous = band;
    time += 300_000;
  }
  assert.equal(isRisingAlert("normal", "critical"), true);
  for (const fields of [{ stationId: "23" }, { unit: "cm" }, { verticalDatum: null }]) {
    const other = { stationId: "22", unit: "m", verticalDatum: "MSL", ...fields };
    assert.equal(applyBangBuaPolicy(other), other);
  }
});

test("a cold Bang Bua instance checks earlier observations only inside the release interval", async () => {
  for (const [levels, status] of [[[0.8, 0.79], "critical"], [[0.8, 0.75], "warning"], [[], "warning"]]) {
    let calls = 0;
    const monitoring = service({ request: async url => {
      if (url.pathname.includes("overview")) return json({ stations: [row({ wl: 0.78 })] });
      calls++;
      return json({ id: 22, hours: 24, points: [
        ...levels.map((wl, index) => ({ t: iso(start - (15 - index * 5) * 60_000), wl })),
        { t: iso(start - 60_000), wl: 0.90 }, // After the reading being classified.
      ] });
    } });
    assert.equal((await monitoring.getWater()).waterStatus, status);
    assert.equal((await monitoring.getWater()).waterStatus, status);
    assert.equal(calls, 1);
  }
});

test("a newly observed source-marked stale value does not displace a fresh alternative", async () => {
  const monitoring = service({
    env: { MONITORING_LOG: "off", BMA_DIRECT_ENABLED: "true" },
    request: async () => json({ stations: [row({ measured_at: "2026-12-06 16:59:55" })] },
      { ...cacheHeaders, "X-Cache": "STALE" }),
    providerOverrides: { bma: alternate(() => start) },
  });
  const water = await monitoring.getWater();
  assert.equal(water.source, "bma");
  assert.equal(water.dataStatus, "fresh");
});

test("no-store is never used for cache, persistent observations or stale fallback", async () => {
  let count = 0;
  const records = [];
  const store = {
    async readLatest() { return {}; }, async readProviderHealth() { return {}; },
    async record(...args) { records.push(args); },
  };
  const monitoring = service({ store, request: async () => ++count === 1
    ? json({ stations: [row()] }, { "Cache-Control": "private" }) : new Response(null, { status: 500 }) });
  assert.equal((await monitoring.getWater()).dataStatus, "fresh");
  assert.equal((await monitoring.getWater()).dataStatus, "unavailable");
  assert.equal(count, 2);
  assert.equal(records.some(([, value]) => value.measurement), false);
});

test("an older private reading cannot erase or replace a newer retained observation", async () => {
  let time = start;
  const monitoring = service({
    now: () => time,
    request: async () => time === start ? json({ stations: [row()] })
      : json({ stations: [row({ wl: 0.4, measured_at: "2026-12-06 16:50:00" })] }, { "Cache-Control": "no-store" }),
  });
  const original = await monitoring.getWater();
  time += 300_000;
  const later = await monitoring.getWater();
  assert.equal(later.measuredAt, original.measuredAt);
  assert.equal(later.waterLevel, 0);
  assert.equal(later.dataStatus, "stale");
});

test("dashboard preserves valid water when rain and river fail, with no CDN caching", async () => {
  const monitoring = service({ request: async (url) => url.pathname.includes("overview")
    ? json({ stations: [row()] }) : new Response(null, { status: 500 }) });
  const result = await call(createMonitoringApi(monitoring, () => start), "/api/dashboard");
  assert.equal(result.status, 200);
  assert.equal(result.body.status, "partial");
  assert.equal(result.body.water.waterLevel, 0);
  assert.equal(result.body.rainfall.dataStatus, "unavailable");
  assert.equal(result.body.river.dataStatus, "unavailable");
  assert.equal(result.headers["Vercel-CDN-Cache-Control"], "no-store");
});

test("public route validation and CDN min of upstream Age, limits and measurement age", async () => {
  let calls = 0;
  const monitoring = service({ request: async () => {
    calls++;
    return json({ stations: [row({ measured_at: "2026-12-06 16:40:12" })] }, { ...cacheHeaders, Age: "50" });
  } });
  const api = createMonitoringApi(monitoring, () => start);
  assert.equal((await call(api, "/api/water-level/history?stationId=99")).status, 400);
  assert.equal((await call(api, "/api/water-level/history?hours=24&hours=72")).status, 400);
  assert.equal((await call(api, "/api/dashboard?url=https://example.org")).status, 400);
  assert.equal((await call(api, "/api/dashboard", "POST")).status, 405);
  assert.equal((await call(api, "/api/system/status")).headers["Cache-Control"], "no-store");
  assert.equal(calls, 0);
  const first = await call(api, "/api/water-level/latest");
  assert.equal(first.status, 200);
  assert.equal(first.headers["Vercel-CDN-Cache-Control"], "public, s-maxage=10");
  const privateRequest = await call(api, "/api/water-level/latest", "GET", { authorization: "Bearer example" });
  assert.equal(privateRequest.headers["Vercel-CDN-Cache-Control"], "no-store");
});

test("history is independent, ordered, deduplicated and preserves valid observations only", async () => {
  const monitoring = service({ request: async (url) => {
    assert.equal(url.href, "https://flood.pop.in.th/api_history.php?id=22&h=168");
    return json({ id: 22, hours: 168, points: [
      { t: "2026-12-06 16:40:00", wl: 0, mn: -0.4, mx: 0.1 },
      { t: "2026-12-06 16:30:00", wl: -0.4, mn: -99 },
      { t: "2026-12-06 16:30:00", wl: -0.41 },
      { t: "2026-12-06 16:20:00", wl: null },
      { t: "2026-12-06 16:10:00", wl: -99 },
      { t: "2026-12-06 17:01:00", wl: 1 },
    ] });
  } });
  const result = await call(createMonitoringApi(monitoring, () => start), "/api/water-level/history?stationId=22&hours=168");
  assert.equal(result.status, 200);
  assert.equal(result.body.aggregated, true);
  assert.deepEqual(result.body.points.map(({ waterLevel }) => waterLevel), [-0.41, 0]);
});

test("provider transport blocks redirect targets, unexpected MIME and excessive JSON", async () => {
  await assert.rejects(fetchProviderJson("https://example.org", { request: () => assert.fail("allowlist") }),
    (error) => error.reason === "invalid_upstream");
  await assert.rejects(fetchProviderJson("https://flood.pop.in.th", { request: async (_url, options) => {
    assert.equal(options.redirect, "error");
    assert.ok(options.signal instanceof AbortSignal);
    return new Response("<html>");
  } }), (error) => error.reason === "invalid_content_type");
  await assert.rejects(fetchProviderJson("https://flood.pop.in.th", {
    request: async () => json({ text: "a".repeat(2 * 1024 * 1024) }),
  }), (error) => error.reason === "response_too_large");
});

test("persistent observation store restores last-known-good and deduplicates station, timestamp and provider", async (t) => {
  const directory = await mkdtemp(join(tmpdir(), "flood-store-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const filename = join(directory, "monitoring.json");
  const store = createMonitoringStore(filename, { now: () => start });
  const first = service({ store, request: async () => json({ stations: [row()] }) });
  const water = await first.getWater();
  await store.record("popnix", { measurement: water, health: { state: "healthy" } });
  await store.record("bma", { measurement: { ...water, source: "bma" }, health: { state: "healthy" } });
  const file = JSON.parse(await readFile(filename, "utf8"));
  assert.equal(file.observations.length, 1);
  assert.deepEqual(Object.keys(file.observations[0].readings), ["popnix", "bma"]);
  const restarted = service({ store: createMonitoringStore(filename, { now: () => start }),
    request: async () => new Response(null, { status: 500 }) });
  assert.equal((await restarted.getWater()).dataStatus, "stale");
  assert.equal((await restarted.getWater()).waterLevel, 0);
});

test("native HTTP server routes normalized, legacy, alerts and SPA without real upstream calls", async (t) => {
  const directory = await mkdtemp(join(tmpdir(), "flood-http-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  await writeFile(join(directory, "index.html"), "<!doctype html><title>Test</title>");
  const server = createAppServer({
    directory,
    now: () => start,
    env: { MONITORING_LOG: "off", LINE_ALERT_API_KEY: "test" },
    request: async (url) => {
      if (url.hostname === "weather.bangkok.go.th") {
        return json([{ rain_code: "RF.BKA.02", adjust: 1, status: 1, rf5min: 0, site_timestamp: `/Date(${start})/` }]);
      }
      if (url.pathname.includes("overview")) return json({ stations: [row()] });
      return json({ stations: [] });
    },
  });
  const listener = server.listeners("request")[0];
  const run = (path, method) => call(listener, path, method);
  assert.equal((await run("/api/dashboard")).body.water.waterLevel, 0);
  assert.equal((await run("/api/popnix/overview")).body.stations[0].id, 22);
  assert.deepEqual((await run("/api/weather/rain?site=canal")).body.observation, { measuredAt: start, mm: 0 });
  assert.equal((await run("/api/alerts/line")).headers.Allow, "POST");
  assert.equal((await run("/api/alerts/check", "POST")).status, 401);
  assert.equal((await run("/api/unknown")).status, 404);
  assert.equal((await run("/water", "HEAD")).status, 200);
  assert.equal((await run("/assets/missing.js")).status, 404);
});
