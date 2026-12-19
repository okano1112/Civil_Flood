import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  dashboardQueryOptions, displayDashboard, historyQueryOptions, liveStatus, nearbyRainfall, useDashboard,
} from "../src/data/dashboard.js";
import { useSceneRain } from "../src/data/sceneRain.js";
import { DebugContext } from "../src/simulation/DebugContext.js";
import { elevationUnit } from "../src/lib/format.js";

// Synthetic observations exercise presentation and caching without contacting any provider.
const measuredAt = "2026-01-14T18:00:00.000Z";
const freshUntil = "2026-01-14T18:20:00.000Z";
const expiresAt = "2026-01-14T19:00:00.000Z";
const now = Date.parse("2026-01-14T18:05:00.000Z");
const freshness = { measuredAt, freshUntil, expiresAt, fetchedAt: measuredAt, dataStatus: "fresh" };
const snapshot = {
  water: {
    ...freshness,
    stationId: "22",
    providerStationId: "example",
    stationName: "คลองทดสอบ",
    latitude: 13.85,
    longitude: 100.58,
    source: "bma",
    waterLevel: 0,
    warningLevel: 0.25,
    criticalLevel: 0.5,
    leftBankLevel: 1.2,
    rightBankLevel: null,
    bedLevel: -0.5,
    unit: "m",
    verticalDatum: "MSL",
    failover: true,
    waterStatus: "normal",
  },
  river: {
    source: "popnix",
    selectedStationCode: "example:river",
    stations: [{
      ...freshness, code: "example:river", waterLevel: -0.14, bank: 3, unit: "m", verticalDatum: null,
    }],
  },
  rainfall: {
    source: "popnix",
    stations: [{
      ...freshness, code: "example:rain", lat: 13.85, lng: 100.58, hour1: 0, hour3: null, hour24: 1,
    }],
  },
};

test("simulation never reads a cached live dashboard or falls back to live rain for a missing test sensor", () => {
  const client = new QueryClient();
  const publicKey = dashboardQueryOptions().queryKey;
  const cached = { get water() { throw new Error("read live station in simulation"); } };
  client.setQueryData(publicKey, cached);
  client.setQueryData(["scene-rain", "river"], { observation: { measuredAt: now, mm: 12 } });
  const debug = { dashboard: { snapshot: { water: { waterLevel: 0.82 } }, now }, rain: { canal: { mm: 0 } } };
  function Probe() {
    const dashboard = useDashboard();
    const canal = useSceneRain("canal", now);
    const river = useSceneRain("river", now);
    assert.equal(dashboard, debug.dashboard);
    assert.equal(canal.kind, "dry");
    assert.equal(river.kind, "unavailable");
    assert.equal(river.mm, undefined);
    return null;
  }
  renderToStaticMarkup(createElement(QueryClientProvider, { client },
    createElement(DebugContext.Provider, { value: debug }, createElement(Probe))));
  assert.equal(client.getQueryData(publicKey), cached);
  assert.equal(client.getQueryData(["scene-rain", "river"]).observation.mm, 12);
  client.clear();
});

test("reads display age from measurement deadlines even when a cached response says fresh", () => {
  assert.equal(liveStatus(snapshot.water, now), "fresh");
  assert.equal(liveStatus(snapshot.water, Date.parse(freshUntil)), "stale");
  assert.equal(liveStatus(snapshot.water, Date.parse(expiresAt)), "unavailable");
  assert.equal(liveStatus(snapshot.water, now, true), "stale");
  assert.equal(liveStatus({ ...snapshot.water, measuredAt: null }, now), "unavailable");
});

test("displays independent categories, numeric zero, provider provenance and known reference datums", () => {
  const result = displayDashboard(snapshot, now);
  assert.equal(result.status, "fresh");
  assert.equal(result.water.waterLevel, 0);
  assert.equal(result.water.source, "bma");
  assert.equal(result.water.failover, true);
  assert.equal(result.water.bankLabel, "ตลิ่งซ้าย");
  assert.equal(result.water.bed, -0.5);
  assert.equal(elevationUnit(result.water), "ม.รทก.");
  assert.equal(result.river.waterLevel, -0.14);
  assert.equal(result.river.bankLevel, 3);
  assert.equal(result.river.bank, null);
  assert.equal(elevationUnit(result.river), "ม.");
  const [rain] = nearbyRainfall(result.rainfall, { lat: 13.85, lng: 100.58 });
  assert.equal(rain.hour1, 0);
  assert.equal(rain.hour3, null);

  const partial = displayDashboard({ ...snapshot, water: { dataStatus: "unavailable" } }, now);
  assert.equal(partial.status, "partial");
  assert.equal(partial.water, null);
  assert.equal(partial.river.waterLevel, -0.14);
  assert.equal(partial.rainfall[0].hour1, 0);

  const expired = displayDashboard(snapshot, Date.parse(expiresAt));
  assert.equal(expired.status, "unavailable");
  assert.equal(expired.water, null);
  assert.equal(expired.river, undefined);
  assert.equal(expired.rainfall[0].hour1, null);
  assert.equal(expired.lastWaterUpdate, Date.parse(measuredAt));
});

test("selects the first usable reading for the configured river station", () => {
  const [selected] = snapshot.river.stations;
  const stations = [
    { ...selected, code: "example:other", waterLevel: 3 },
    { ...selected, dataStatus: "unavailable" },
    selected,
  ];
  const result = displayDashboard({ ...snapshot, river: { ...snapshot.river, stations } }, now);
  assert.equal(result.river.waterLevel, -0.14);
});

test("applies the minimum rate-limit cooldown and respects Retry-After for HTTP 503", async (context) => {
  const responses = [
    new Response(null, { status: 429 }),
    new Response(null, { status: 503, headers: { "Retry-After": "30" } }),
  ];
  context.mock.method(globalThis, "fetch", async () => responses.shift());
  const options = dashboardQueryOptions();

  const beforeRateLimit = Date.now();
  await assert.rejects(options.queryFn({}), (error) =>
    error.status === 429 && error.retryAt >= beforeRateLimit + 120_000 && !options.retry(0, error));
  const beforeUnavailable = Date.now();
  await assert.rejects(options.queryFn({}), (error) =>
    error.status === 503 && error.retryAt >= beforeUnavailable + 30_000 && !options.retry(0, error));
});

test("shares a dashboard query across consumers and loads history only from its separate range key", async (context) => {
  const fetch = context.mock.method(globalThis, "fetch", async (path) => {
    if (path === "/api/dashboard") return Response.json(snapshot);
    return Response.json({
      stationId: "22", hours: 24,
      points: [
        { measuredAt: "invalid-date", waterLevel: 1 },
        { measuredAt, waterLevel: 0, min: null, max: null },
      ],
    });
  });
  const client = new QueryClient();

  try {
    const dashboard = dashboardQueryOptions();
    await Promise.all([client.fetchQuery(dashboard), client.fetchQuery(dashboardQueryOptions())]);
    assert.equal(fetch.mock.callCount(), 1);
    assert.equal(fetch.mock.calls[0].arguments[0], "/api/dashboard");
    assert.ok(fetch.mock.calls[0].arguments[1].signal instanceof AbortSignal);
    assert.equal(dashboard.refetchOnWindowFocus, false);
    assert.equal(dashboard.refetchIntervalInBackground, false);
    assert.equal(dashboard.staleTime, 120_000);
    const retryAt = new Date(Date.now() + 5 * 60_000).toISOString();
    assert.ok(dashboard.refetchInterval({ state: { data: { retryAt } } }) >= 295_000);

    const history = await client.fetchQuery(historyQueryOptions(22, 24));
    assert.equal(fetch.mock.calls[1].arguments[0], "/api/water-level/history?stationId=22&hours=24");
    assert.deepEqual(history.points, [{ at: Date.parse(measuredAt), waterLevel: 0, min: null, max: null }]);
    assert.deepEqual(historyQueryOptions(22, 72).queryKey, ["monitoring", "history", "22", 72]);
  } finally {
    client.clear();
  }
});
