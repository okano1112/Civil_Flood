import assert from "node:assert/strict";
import { test } from "node:test";
import { createSceneRainApi } from "../server/sceneRain.js";
import { sceneRainStatus } from "../src/lib/sceneRain.js";

const now = Date.parse("2026-12-04T06:55:00Z");
const minute = 60_000;

function gauge(rain_code, rf5min, overrides = {}) {
  return { rain_code, rf5min, adjust: 1, status: 1, site_timestamp: `/Date(${now - 5 * minute})/`, ...overrides };
}

async function call(api, site, method = "GET") {
  let result;
  await api({ url: `/api/weather/rain?site=${site}`, method }, {
    writeHead(status, headers) {
      return { end: (body) => { result = { status, headers, body: JSON.parse(body) }; } };
    },
  }, () => assert.fail("rain route was not matched"));
  return result;
}

test("loads both configured gauges from one shared live BMA request and preserves the measured time", async () => {
  let requested = 0;
  let time = now;
  const api = createSceneRainApi({
    now: () => time,
    request: async (url, options) => {
      requested += 1;
      assert.equal(url.href, "https://weather.bangkok.go.th/rain/PageMap/GetDataForUpdate");
      assert.equal(options.method, "POST");
      return Response.json([gauge("RF.BKA.02", 0.5), gauge("RF.PNK.03", 0)], {
        headers: { "Cache-Control": "public, max-age=60" },
      });
    },
  });
  const [canal, river] = await Promise.all([call(api, "canal"), call(api, "river")]);
  assert.equal(requested, 1);
  assert.equal(canal.status, 200);
  assert.deepEqual(canal.body.observation, { mm: 0.5, measuredAt: now - 5 * minute });
  assert.deepEqual(river.body.observation, { mm: 0, measuredAt: now - 5 * minute });
  assert.equal(canal.headers["Cache-Control"], "public, max-age=60");
  time += minute;
  await call(api, "canal");
  assert.equal(requested, 2);
});

test("rejects unsupported sites and withholds missing or unavailable rainfall measurements", async () => {
  const api = createSceneRainApi({
    now: () => now,
    request: async () => Response.json([
      gauge("RF.BKA.02", null, { rf1hr: 12 }),
      gauge("RF.PNK.03", 1, { status: 0 }),
    ]),
  });
  assert.equal((await call(api, "elsewhere")).status, 400);
  assert.equal((await call(api, "canal&site=river")).status, 400);
  assert.equal((await call(api, "canal", "POST")).status, 405);
  assert.equal((await call(api, "canal")).body.observation, null);
  assert.equal((await call(api, "river")).body.observation, null);
});

test("backs off when the BMA API is rate limited and retries after its deadline", async () => {
  let requested = 0;
  let time = now;
  const api = createSceneRainApi({
    now: () => time,
    request: async () => {
      requested += 1;
      return requested === 1
        ? new Response(null, { status: 429, headers: { "Retry-After": "90" } })
        : Response.json([]);
    },
  });
  assert.equal((await call(api, "canal")).headers["Retry-After"], "90");
  time += minute;
  assert.equal((await call(api, "river")).headers["Retry-After"], "30");
  assert.equal(requested, 1);
  time += 30_000;
  assert.equal((await call(api, "river")).status, 200);
  assert.equal(requested, 2);
});

test("rain animation requires a fresh positive 5-minute observation", () => {
  const query = (measuredAt, mm) => ({ data: { observation: { measuredAt, mm } } });
  const wet = query(now - 5 * minute, 0.5);
  assert.equal(sceneRainStatus(wet, now).isRaining, true);
  assert.equal(sceneRainStatus(query(now, 0), now).kind, "dry");
  assert.equal(sceneRainStatus(wet, now + 11 * minute).kind, "unavailable");
  assert.equal(sceneRainStatus(query(now + minute, 2), now).kind, "unavailable");
  assert.equal(sceneRainStatus(query(now, null), now).kind, "unavailable");
  assert.equal(sceneRainStatus({ ...wet, isError: true }, now).kind, "unavailable");
});

test("BMA private or stale responses cannot be cached publicly by the scene route", async () => {
  let requested = 0;
  const api = createSceneRainApi({
    now: () => now,
    request: async () => {
      requested++;
      return Response.json([gauge("RF.BKA.02", 1)], {
        headers: { "Cache-Control": "private, max-age=60" },
      });
    },
  });
  assert.equal((await call(api, "canal")).headers["Cache-Control"], "no-store");
  assert.equal((await call(api, "canal")).headers["Cache-Control"], "no-store");
  assert.equal(requested, 2);

  const staleApi = createSceneRainApi({
    now: () => now,
    request: async () => Response.json([gauge("RF.BKA.02", 1)], {
      headers: { "Cache-Control": "public, max-age=60", "X-Cache": "STALE" },
    }),
  });
  const stale = await call(staleApi, "canal");
  assert.equal(stale.headers["Cache-Control"], "no-store");
  assert.equal(stale.body.observation, null);
});
