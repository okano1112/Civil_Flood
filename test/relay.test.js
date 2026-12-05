import assert from "node:assert/strict";
import test from "node:test";
import { createPopnixRelay } from "../server/popnix.js";

const prefix = "/api/popnix/";
const start = Date.parse("2026-12-03T10:00:00Z");

async function run(relay, path, method = "GET") {
  const result = {};
  await relay({ url: path, method }, {
    writeHead(status, headers) {
      result.status = status;
      result.headers = headers;
      return this;
    },
    end(body) {
      result.payload = JSON.parse(body);
    },
  }, () => { result.next = true; });
  return result;
}

test("ตัวกลางรับเฉพาะ GET และพารามิเตอร์ที่เว็บไซต์ใช้", async () => {
  const relay = createPopnixRelay({ request: () => assert.fail("invalid inputs must not reach POPNIX") });
  assert.deepEqual(await run(relay, "/history"), { next: true });
  assert.equal((await run(relay, prefix + "api_rain.php", "POST")).status, 405);
  assert.equal((await run(relay, prefix + "api_unknown.php")).status, 404);
  assert.equal((await run(relay, prefix + "api_history.php?id=22&h=7")).status, 400);
  assert.equal((await run(relay, prefix + "api_history.php?id=22&id=23")).status, 400);
  assert.equal((await run(relay, prefix + "api_rain.php?at=yesterday")).status, 400);
});

test("รวมคำขอพร้อมกันและใช้แคชจนถึงเวลาที่ POPNIX กำหนด", async () => {
  const requests = [];
  let now = start;
  const relay = createPopnixRelay({
    request: async (url) => {
      requests.push(url.href);
      return new Response('{"id":22,"hours":24,"points":[{"wl":-0.1}]}', {
        headers: { "Content-Type": "application/json", "Cache-Control": "public, max-age=60", "X-Cache": "HIT" },
      });
    },
    now: () => now,
  });
  const [first, second] = await Promise.all([
    run(relay, prefix + "api_history.php?id=22"),
    run(relay, prefix + "api_history.php?h=24&id=22"),
  ]);
  assert.deepEqual(first, second);
  assert.equal(first.payload.points[0].wl, -0.1);
  assert.deepEqual(requests, ["https://flood.pop.in.th/api_history.php?id=22&h=24"]);

  now += 45_000;
  const cached = await run(relay, prefix + "api_history.php?id=22");
  assert.equal(cached.headers.Age, "45");
  assert.equal(requests.length, 1);

  now += 15_000;
  await run(relay, prefix + "api_history.php?id=22");
  assert.equal(requests.length, 2);
});

test("หยุดเรียกทุก endpoint ชั่วคราวเมื่อ POPNIX ตอบ HTTP 429", async () => {
  let count = 0;
  let now = start;
  const relay = createPopnixRelay({
    request: async () => {
      count++;
      return Response.json({ error: "limit" }, { status: 429, headers: { "Retry-After": "120" } });
    },
    now: () => now,
  });
  const first = await run(relay, prefix + "api_rain.php");
  assert.equal(first.status, 429);
  assert.equal(first.headers["Retry-After"], "120");
  now += 60_000;
  const blocked = await run(relay, prefix + "api_roads.php");
  assert.equal(blocked.status, 429);
  assert.equal(blocked.headers["Retry-After"], "60");
  assert.equal(count, 1);
});

test("แสดงข้อผิดพลาดเมื่อเชื่อมต่อไม่ได้และเคารพ no-store", async () => {
  let count = 0;
  const relay = createPopnixRelay({
    request: async () => {
      if (++count === 1) throw new TypeError("connection failed");
      return Response.json({ stations: [] }, { headers: { "Cache-Control": "no-store, max-age=60" } });
    },
  });
  assert.equal((await run(relay, prefix + "api_rain.php")).status, 502);
  assert.equal((await run(relay, prefix + "api_rain.php")).headers["Cache-Control"], "no-store, max-age=60");
  await run(relay, prefix + "api_rain.php");
  assert.equal(count, 3);
});

test("ส่ง 502 สำหรับ JSON ที่เสียหายและเรียกต้นทางใหม่ทันที", async () => {
  const requests = [];
  let count = 0;
  const headers = { "Content-Type": "application/json", "Cache-Control": "public, max-age=60" };
  const relay = createPopnixRelay({
    request: async (url) => {
      requests.push(url.href);
      return new Response(++count === 1 ? '{"stations":' : '{"stations":[]}', { headers });
    },
    now: () => start,
  });

  const rejected = await run(relay, prefix + "api_river.php");
  assert.equal(rejected.status, 502);
  assert.equal(rejected.headers["Cache-Control"], "no-store");
  const recovered = await run(relay, prefix + "api_river.php");
  assert.equal(recovered.status, 200);
  assert.deepEqual(recovered.payload, { stations: [] });
  assert.deepEqual(requests, Array(2).fill("https://flood.pop.in.th/api_river.php"));
});
