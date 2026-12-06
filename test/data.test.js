import assert from "node:assert/strict";
import test from "node:test";
import { QueryClient } from "@tanstack/react-query";
import {
  adaptHistory, adaptOverview, adaptRain, adaptRiver, adaptRoads, parseThaiTimestamp, selectRiverStation,
} from "../src/data/adapters.js";
import { readLastKnown, storeLastKnown } from "../src/data/cache.js";
import { fetchPopnix, shouldRetry } from "../src/data/popnix.js";
import { popnixQueryOptions } from "../src/data/queries.js";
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

test("แยกค่าคลองบางบัวกับค่าปากคลองตลาดตามรหัสสถานีและชื่อแหล่งน้ำ", () => {
  const overview = adaptOverview({ stations: [
    { id: 76, name: "ระดับน้ำ", river: "แม่น้ำเจ้าพระยา", wl: 1.21 },
    { id: 22, name: "ผิดแหล่งน้ำ", river: "คลองอื่น", wl: 3 },
    { id: 22, name: "ค.บางบัว", river: "คลองบางบัว", wl: -0.15, bank: 0.8 },
  ] });
  const neighbors = [
    { code: "bma:22", name: "ค.บางบัว", river: "คลองบางบัว", wl: 0.5 },
    { code: "bma:76", name: "ค.หลอด ส.ปากคลองตลาด", river: "คลองหลอด", wl: 0.9 },
    { code: "bma:77", name: "ส.ปากคลองตลาด", river: "แม่น้ำเจ้าพระยา", wl: 1.8 },
  ];
  const target = {
    code: "bma:76", name: "ส.ปากคลองตลาด", river: "แม่น้ำเจ้าพระยา", agency: "กทม.",
    wl: "1.21", bank: "2.8", measured_at: measured,
  };

  assert.deepEqual(overview.stations.map(({ id, waterLevel, bank }) => [id, waterLevel, bank]), [[22, -0.15, 0.8]]);

  const river = selectRiverStation(adaptRiver({ stations: [...neighbors, target] }).stations);
  assert.equal(river.code, "bma:76");
  assert.equal(river.river, "แม่น้ำเจ้าพระยา");
  assert.equal(river.waterLevel, 1.21);
  assert.equal(river.bank, 2.8);
  assert.equal(river.measuredAt, timestamp);

  assert.equal(selectRiverStation(adaptRiver({ stations: neighbors }).stations), undefined);
  const withoutReading = selectRiverStation(adaptRiver({ stations: [...neighbors, { ...target, wl: null, bank: null }] }).stations);
  assert.equal(withoutReading.waterLevel, null);
  assert.equal(withoutReading.bank, null);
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

test("เก็บค่าตรวจวัดเดิมพร้อมสถานะข้อมูลเก่าจนกว่า API จะส่งค่าที่ใช้ได้", async (context) => {
  const fetch = context.mock.method(globalThis, "fetch");
  const client = new QueryClient();
  const options = {
    ...popnixQueryOptions({
      path: "/overview",
      adapt: adaptOverview,
      hasMeasurements: ({ stations }) => stations.some((station) => station.waterLevel !== null),
    }),
    staleTime: 0,
    retry: false,
  };
  assert.deepEqual(options.queryKey, ["popnix", "/api_overview.php?"]);
  const station = { id: 22, name: "ค.บางบัว", river: "คลองบางบัว", wl: -0.15, measured_at: measured };

  fetch.mock.mockImplementationOnce(async () => Response.json({ stations: [] }));
  const empty = await client.fetchQuery(options);
  assert.deepEqual(empty.value.stations, []);
  assert.equal(empty.restored, undefined);

  fetch.mock.mockImplementationOnce(async () => Response.json({ stations: [station] }));
  const first = await client.fetchQuery(options);
  assert.equal(first.value.stations[0].waterLevel, -0.15);

  fetch.mock.mockImplementationOnce(async () => Response.json({ stations: [] }));
  const restored = await client.fetchQuery(options);
  assert.equal(restored.restored, true);
  assert.equal(restored.value.stations[0].measuredAt, timestamp);
  assert.equal(restored.receivedAt, first.receivedAt);

  fetch.mock.mockImplementationOnce(async () => Response.json({ stations: [] }, { status: 502 }));
  await assert.rejects(client.fetchQuery(options), { status: 502 });
  assert.deepEqual(client.getQueryData(options.queryKey), restored);

  fetch.mock.mockImplementationOnce(async () => Response.json({ stations: [{ ...station, wl: 0 }] }));
  const updated = await client.fetchQuery(options);
  assert.equal(updated.value.stations[0].waterLevel, 0);
  assert.equal(updated.restored, undefined);
});

test("fetch ผ่าน origin เดียวกัน คำนึงถึงอายุแคช ตรวจรูปแบบ และชะลอหลัง HTTP 429", async (context) => {
  const fetch = context.mock.method(globalThis, "fetch");
  fetch.mock.mockImplementationOnce(async () => new Response('{"stations":[]}', {
    headers: { "Content-Type": "application/json", "Cache-Control": "public, max-age=120", Age: "30", "X-Cache": "STALE" },
  }));
  const result = await fetchPopnix("/overview", { w: 60 });
  assert.equal(fetch.mock.calls[0].arguments[0], "/api/popnix/overview?w=60");
  assert.equal(fetch.mock.calls[0].arguments[1].credentials, "same-origin");
  assert.equal(result.refreshMs, 90_000);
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

  const before = Date.now();
  fetch.mock.mockImplementationOnce(async () => new Response(null, { status: 429, headers: { "Retry-After": "120" } }));
  await assert.rejects(fetchPopnix("/api_overview.php"), (error) =>
    error.status === 429 && error.retryAt >= before + 120_000 && !shouldRetry(0, error));
  await assert.rejects(fetchPopnix("/api_rain.php"), (error) => error.status === 429 && error.retryAt >= before + 120_000);
  assert.equal(fetch.mock.callCount(), 4);
});
