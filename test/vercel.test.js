import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { Readable } from "node:stream";
import test from "node:test";

async function callHandler(file, url, { method = "GET", headers = {}, body } = {}) {
  const { default: handler } = await import(`../api/${file}.js`);
  const request = body ? Readable.from([Buffer.from(body)]) : {};
  Object.assign(request, { url, method, headers });
  const result = {};
  await handler(request, {
    writeHead(status, headers) {
      result.status = status;
      result.headers = headers;
      return this;
    },
    end(body) {
      if (body) result.body = JSON.parse(body);
    },
  });
  return result;
}

test("Vercel สงวนเส้นทาง API, assets, โลโก้ และภาพ LINE ให้ทำงานแยกจากหน้าเว็บ", async () => {
  const config = JSON.parse(await readFile(new URL("../vercel.json", import.meta.url), "utf8"));
  const [fallback] = config.rewrites;
  const pagePaths = new RegExp(`^${fallback.source}$`);
  assert.equal(fallback.destination, "/index.html");
  assert.equal(pagePaths.test("/water"), true);
  assert.equal(pagePaths.test("/river"), true);
  assert.equal(pagePaths.test("/api"), false);
  assert.equal(pagePaths.test("/api/popnix/river"), false);
  assert.equal(pagePaths.test("/assets/index.js"), false);
  assert.equal(pagePaths.test("/bimclub-logo.png"), false);
  assert.equal(pagePaths.test("/spu-logo.png"), false);
  assert.equal(pagePaths.test("/line"), false);
  assert.equal(pagePaths.test("/line/canal-alert.png"), false);
  assert.equal(pagePaths.test("/lineup"), true);
  assert.equal(config.build.env.NODEJS_HELPERS, "0");
});

test("Vercel Functions เรียกข้อมูลระดับน้ำ ฝน และเส้นทางแจ้งเตือนผ่านตัวจัดการเดิม", async (context) => {
  const measuredAt = Date.now() - 60_000;
  const requests = [];
  context.mock.method(globalThis, "fetch", async (input, options) => {
    const url = new URL(input);
    requests.push([url.href, options.method ?? "GET"]);
    if (url.hostname === "api.line.me") {
      assert.equal(JSON.parse(options.body).messages[0].text, "ทดสอบ Vercel");
      return new Response(null, { headers: { "X-Line-Request-Id": "test-request" } });
    }
    if (url.hostname === "weather.bangkok.go.th") {
      return Response.json([{
        rain_code: "RF.PNK.03", adjust: 1, status: 1, rf5min: 1.2,
        site_timestamp: `/Date(${measuredAt})/`,
      }]);
    }
    return Response.json({ source: url.pathname });
  });

  const endpoints = [
    ["overview", "?w=30"],
    ["history", "?id=22&h=72"],
    ["rain", ""],
    ["river", ""],
    ["roads", ""],
  ];
  for (const [endpoint, query] of endpoints) {
    const route = `popnix/${endpoint}`;
    const result = await callHandler(route, `/api/${route}${query}`);
    assert.equal(result.status, 200);
    assert.equal(result.headers["Content-Type"], "application/json; charset=utf-8");
    assert.equal(result.body.source, `/api_${endpoint}.php`);
  }
  const rain = await callHandler("weather/rain", "/api/weather/rain?site=river");
  assert.equal(rain.status, 200);
  assert.deepEqual(rain.body.observation, { measuredAt, mm: 1.2 });

  const originalEnv = process.env;
  context.after(() => { process.env = originalEnv; });
  process.env = {
    ...originalEnv,
    LINE_CHANNEL_ACCESS_TOKEN: "test-access-token",
    LINE_TARGET_ID: "U" + "0".repeat(32),
    LINE_ALERT_API_KEY: "test-api-key",
  };

  const alerts = await callHandler("alerts/line", "/api/alerts/line");
  assert.equal(alerts.status, 405);
  assert.equal(alerts.headers.Allow, "POST");
  const sent = await callHandler("alerts/line", "/api/alerts/line", {
    method: "POST",
    headers: { authorization: "Bearer test-api-key", "content-type": "application/json" },
    body: JSON.stringify({ message: "ทดสอบ Vercel" }),
  });
  assert.equal(sent.status, 200);
  assert.equal(sent.body.requestId, "test-request");
  assert.deepEqual(requests, [
    ["https://flood.pop.in.th/api_overview.php?w=30", "GET"],
    ["https://flood.pop.in.th/api_history.php?id=22&h=72", "GET"],
    ["https://flood.pop.in.th/api_rain.php", "GET"],
    ["https://flood.pop.in.th/api_river.php", "GET"],
    ["https://flood.pop.in.th/api_roads.php", "GET"],
    ["https://weather.bangkok.go.th/rain/PageMap/GetDataForUpdate", "POST"],
    ["https://api.line.me/v2/bot/message/push", "POST"],
  ]);
});

test("normalized Vercel dashboard handler keeps partial data and normalized history contracts", async (context) => {
  const originalEnv = process.env;
  context.after(() => { process.env = originalEnv; });
  process.env = { ...originalEnv, MONITORING_LOG: "off", DATA_SOURCE_MODE: "popnix" };
  let upstreamCalls = 0;
  const observation = new Date(Date.now() - 60_000).toISOString();
  context.mock.method(globalThis, "fetch", async (input) => {
    upstreamCalls++;
    const url = new URL(input);
    assert.equal(url.hostname, "flood.pop.in.th");
    if (url.pathname.includes("overview")) {
      return Response.json({ stations: [{ id: 22, name: "สถานี mock", river: "คลองบางบัว", wl: 0, measured_at: observation }] });
    }
    if (url.pathname.includes("history")) {
      return Response.json({ id: 22, hours: 24, points: [{ t: observation, wl: -0.1 }] });
    }
    return new Response(null, { status: 500 });
  });

  const dashboard = await callHandler("dashboard", "/api/dashboard");
  assert.equal(dashboard.status, 200);
  assert.equal(dashboard.body.status, "partial");
  assert.equal(dashboard.body.water.waterLevel, 0);
  assert.equal(dashboard.headers["Vercel-CDN-Cache-Control"], "no-store");
  const history = await callHandler("water-level/history", "/api/water-level/history?stationId=22&hours=24");
  assert.equal(history.status, 200);
  assert.equal(history.body.points[0].waterLevel, -0.1);

  const callsBeforeValidation = upstreamCalls;
  const rejected = await callHandler("water-level/history", "/api/water-level/history?stationId=23");
  assert.equal(rejected.status, 400);
  assert.equal(upstreamCalls, callsBeforeValidation);
});
