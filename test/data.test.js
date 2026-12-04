import assert from "node:assert/strict";
import test from "node:test";
import { adaptHistory, adaptOverview, adaptRain, adaptRoads, parseThaiTimestamp } from "../src/data/adapters.js";
import { readLastKnown, storeLastKnown } from "../src/data/cache.js";
import { fetchPopnix, shouldRetry } from "../src/data/popnix.js";
import { isOld } from "../src/lib/format.js";

const measured = "2026-01-15 01:23:45";
const timestamp = Date.parse("2026-01-14T18:23:45Z");

test("รักษาค่าติดลบ ศูนย์ และค่าว่างตามความหมายต้นทาง", () => {
  const { stations } = adaptOverview({
    summary: { generated: measured },
    stations: [
      { id: 91, name: "ต่างพื้นที่", river: "คลองอื่น", wl: 1 },
      { id: "22", name: "ค.บางบัว", river: "คลองบางบัว", wl: -0.15, delta: 0, bank: null, bed: "", measured_at: measured },
      { id: 52, name: "บางบัวอีกจุด", river: "คลองบางบัว", wl: null },
    ],
  });
  assert.deepEqual(stations.map(({ id, waterLevel }) => [id, waterLevel]), [[22, -0.15], [52, null]]);
  assert.equal(stations[0].delta, 0);
  assert.equal(stations[0].bank, null);
  assert.equal(stations[0].bed, null);
  assert.equal(stations[0].measuredAt, timestamp);
  assert.equal(parseThaiTimestamp(""), null);
  assert.equal(parseThaiTimestamp(null), null);
});

test("ตรวจโครงสร้างก่อนใช้และติดป้ายข้อมูลย้อนหลังที่รวมช่วงเวลา", () => {
  assert.throws(() => adaptOverview({ error: "unavailable" }), /รูปแบบข้อมูล/);
  assert.throws(() => adaptHistory({ id: 23, hours: 24, points: [] }, 22, 24), /ช่วงเวลาที่เลือก/);
  const points = [
    { t: "2026-01-15 02:00:00", wl: null, mn: null, mx: null },
    { t: "2026-01-15 01:00:00", wl: -0.12, mn: -0.2, mx: 0 },
  ];
  const data = adaptHistory({ id: 22, hours: 168, points }, 22, 168);
  assert.equal(data.aggregated, true);
  assert.deepEqual(data.points.map(({ waterLevel, min, max }) => [waterLevel, min, max]), [[-0.12, -0.2, 0], [null, null, null]]);
  assert.equal(adaptHistory({ id: 22, hours: 72, points: [] }, 22, 72).aggregated, false);
});

test("ฝนเป็นศูนย์เมื่อแหล่งวัดรายงานศูนย์เท่านั้น", () => {
  const rain = adaptRain({ stations: [{ name: "ฝน", code: "bma:test", r1h: 0, r3h: null }] }).stations[0];
  const road = adaptRoads({ roads: [{ name: "ถนน", code: "test", depth: null, grp: 2 }] }).stations[0];
  assert.equal(rain.hour1, 0);
  assert.equal(rain.hour3, null);
  assert.equal(rain.hour24, null);
  assert.equal(road.depth, null);
});

test("ตรวจความสดจากเวลาตรวจวัดของสถานีและสถานะต้นทาง", () => {
  const record = { value: { summary: {} } };
  assert.equal(isOld(record, timestamp, 45, timestamp + 20 * 60_000), false);
  assert.equal(isOld(record, timestamp, 45, timestamp + 46 * 60_000), true);
  assert.equal(isOld({ ...record, upstreamStale: true }, timestamp, 45, timestamp), true);
  assert.equal(isOld({ value: { summary: { scrapeFailing: true } } }, timestamp, 45, timestamp), true);
});

test("แคชใช้ค่าล่าสุดจาก endpoint เดิมและลบตาม no-store", () => {
  const storage = new Map();
  const original = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: {
    getItem: (key) => storage.get(key) ?? null,
    setItem: (key, value) => storage.set(key, value),
    removeItem: (key) => storage.delete(key),
  } });
  try {
    const record = { receivedAt: timestamp, value: { points: [{ waterLevel: -0.1 }] } };
    storeLastKnown("history?id=22&h=24", record, true);
    assert.deepEqual(readLastKnown("history?id=22&h=24"), { ...record, restored: true });
    assert.equal(readLastKnown("history?id=22&h=168"), undefined);
    storeLastKnown("history?id=22&h=24", record, false);
    assert.equal(readLastKnown("history?id=22&h=24"), undefined);
  } finally {
    if (original) Object.defineProperty(globalThis, "localStorage", original);
    else delete globalThis.localStorage;
  }
});

test("fetch ผ่าน origin เดียวกัน เคารพ max-age ตรวจรูปแบบ และชะลอหลัง HTTP 429", async (context) => {
  const fetch = context.mock.method(globalThis, "fetch");
  fetch.mock.mockImplementationOnce(async () => new Response('{"stations":[]}', {
    headers: { "Content-Type": "application/json", "Cache-Control": "public, max-age=120", "X-Cache": "STALE" },
  }));
  const result = await fetchPopnix("/api_overview.php", { w: 60 });
  assert.equal(fetch.mock.calls[0].arguments[0], "/api/popnix/api_overview.php?w=60");
  assert.equal(result.refreshMs, 120_000);
  assert.equal(result.upstreamStale, true);
  assert.deepEqual(result.payload, { stations: [] });

  fetch.mock.mockImplementationOnce(async () => new Response("unexpected HTML", {
    headers: { "Content-Type": "text/html" },
  }));
  await assert.rejects(fetchPopnix("/api_overview.php"), /JSON/);

  fetch.mock.mockImplementationOnce(async () => {
    throw new TypeError("Failed to fetch");
  });
  await assert.rejects(fetchPopnix("/api_overview.php"), (error) => shouldRetry(0, error) && !shouldRetry(1, error));

  fetch.mock.mockImplementationOnce(async () => new Response(null, { status: 429 }));
  await assert.rejects(fetchPopnix("/api_overview.php"), (error) => error.status === 429 && !shouldRetry(0, error));
  await assert.rejects(fetchPopnix("/api_rain.php"), { status: 429 });
  assert.equal(fetch.mock.callCount(), 4);
});
