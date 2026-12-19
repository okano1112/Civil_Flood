import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { Readable } from "node:stream";
import test from "node:test";
import { createApiRouter } from "../server/api-router.js";

async function callHandler(file, url, options) {
  const { default: handler } = await import(`../api/${file}.js`);
  return invoke(handler, url, options);
}

async function invoke(handler, url, { method = "GET", headers = {}, body } = {}) {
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
  const fallback = config.rewrites.at(-1);
  const pagePaths = new RegExp(`^${fallback.source}$`);
  assert.equal(fallback.destination, "/index.html");
  assert.equal(pagePaths.test("/water"), true);
  assert.equal(pagePaths.test("/river"), true);
  assert.equal(pagePaths.test("/simulation"), true);
  assert.equal(pagePaths.test("/simulation-test"), true);
  assert.equal(pagePaths.test("/admin"), true);
  assert.equal(pagePaths.test("/api"), false);
  assert.equal(pagePaths.test("/api/popnix/river"), false);
  assert.equal(pagePaths.test("/api/simulation"), false);
  assert.equal(pagePaths.test("/api/simulation-test"), false);
  assert.equal(pagePaths.test("/api/simulation-test/send-line"), false);
  assert.equal(pagePaths.test("/assets/index.js"), false);
  assert.equal(pagePaths.test("/bimclub-logo.png"), false);
  assert.equal(pagePaths.test("/spu-logo.png"), false);
  assert.equal(pagePaths.test("/line"), false);
  assert.equal(pagePaths.test("/line/water-wave.png"), false);
  assert.equal(pagePaths.test("/line/bang-bua.jpg"), false);
  assert.equal(pagePaths.test("/lineup"), true);
  assert.equal(config.build.env.NODEJS_HELPERS, "0");
});

test("Vercel adds Admin routing to an existing Function and keeps the SPA fallback separate", async () => {
  const config = JSON.parse(await readFile(new URL("../vercel.json", import.meta.url), "utf8"));
  const rewrite = config.rewrites.find(({ source }) => source === "/api/admin");
  assert.equal(rewrite.destination, "/api/simulation-test?__admin_route=1");
  assert.equal((await callHandler("simulation-test", "/api/admin?action=invalid")).status, 404);
  assert.equal((await callHandler("simulation-test", "/api/simulation-test?__admin_route=1&action=invalid")).status, 404);
});

test("Vercel และเครื่องพัฒนาตรวจสิทธิ์ผู้ดูแลก่อนส่งผลจำลองน้ำล้นหรือเปิดหน้ากราฟ", async (context) => {
  const endpoint = "/api/simulation";
  const host = "monitor.example.org";
  const origin = `https://${host}`;
  const email = "presenter@example.org";
  const env = {
    ADMIN_ORIGIN: origin,
    ADMIN_OWNER_EMAIL: "owner@example.org",
    ADMIN_REQUIRE_LOGIN: "true",
    SUPABASE_URL: "https://mock.example.org",
    SUPABASE_PUBLISHABLE_KEY: "test-only",
    SUPABASE_SERVICE_ROLE_KEY: randomBytes(32).toString("hex"),
  };
  let member = true;
  const provider = async (url) => {
    assert.equal(url.origin, env.SUPABASE_URL);
    if (url.pathname === "/auth/v1/token") return Response.json({ access_token: "test-only" });
    if (url.pathname === "/auth/v1/user") return Response.json({
      email, id: "81a87b20-d861-4f2f-ba24-bb59168ae45e", email_confirmed_at: "2026-12-14T01:00:00Z",
      identities: [{ provider: "google", identity_data: { email, email_verified: true } }],
    });
    assert.equal(url.pathname, "/rest/v1/bimclub_admin_members");
    if (member === null) throw new Error("private database failure");
    return Response.json(member ? [{ email, role: "viewer" }] : []);
  };
  const originalEnv = process.env;
  context.after(() => { process.env = originalEnv; });
  process.env = env;
  context.mock.method(globalThis, "fetch", provider);
  const local = createApiRouter({ env, request: provider, localSimulation: true });
  const disabled = createApiRouter({ env: { ...env, ADMIN_REQUIRE_LOGIN: "false" }, localSimulation: true });
  assert.equal((await invoke(disabled, endpoint)).status, 503);
  const login = await invoke(local, "/api/admin?action=login", { method: "POST", headers: { host, origin } });
  const callback = await invoke(local, "/api/admin?action=callback&code=test-only", {
    headers: { host, cookie: login.headers["Set-Cookie"][0].split(";")[0] },
  });
  const cookie = callback.headers["Set-Cookie"][1].split(";")[0];
  const headers = { host, cookie };
  for (const invokeApi of [invoke.bind(null, local), callHandler.bind(null, "simulation")]) {
    const guest = await invokeApi(endpoint, { headers: { host } });
    assert.equal(guest.status, 401);
    assert.equal(guest.body.simulation, undefined);
    assert.equal(guest.headers["Vercel-CDN-Cache-Control"], "no-store");
    const redirect = await invokeApi(`${endpoint}?view=page&stage=15`, { headers: { host } });
    assert.equal(redirect.status, 302);
    assert.equal(redirect.headers.Location, "/admin");
    assert.equal((await invokeApi(endpoint, { headers: { host, cookie: cookie + "x" } })).status, 401);
    assert.equal((await invokeApi(endpoint, { headers })).status, 200);
    member = false;
    assert.equal((await invokeApi(endpoint, { headers })).status, 401);
    member = null;
    const offline = await invokeApi(endpoint, { headers });
    assert.equal(offline.status, 503);
    assert.doesNotMatch(offline.body.error, /private database failure/);
    member = true;
  }
  const simulate = (url) => callHandler("simulation", url, { headers });
  const result = await simulate(`${endpoint}?stage=15&sensor=20`);
  assert.equal(result.status, 200);
  assert.equal(result.headers["Cache-Control"], "private, no-store");
  assert.deepEqual(result.body, {
    simulation: true, bankCm: 0, stageCm: 15, sensorCm: 20, overflowCm: 15,
    label: "น้ำล้นขอบคลอง", tone: "warning", deltaCm: 15, overflow: true,
  });
  const defaultResult = await simulate(endpoint);
  assert.equal(defaultResult.body.stageCm, -15);
  assert.equal(defaultResult.body.sensorCm, 0);
  assert.equal(defaultResult.body.overflowCm, 0);
  const bank = await simulate(`${endpoint}?stage=0&sensor=100`);
  assert.equal(bank.body.overflow, false);
  const page = await simulate(`${endpoint}?view=page&stage=15&sensor=20`);
  assert.equal(page.status, 302);
  assert.equal(page.headers.Location, "/simulation?stage=15&sensor=20");
  for (const query of ["stage=41", "sensor=-1", "stage=1.2", "stage=0&stage=1", "view=", "other=10"]) {
    assert.equal((await simulate(`${endpoint}?${query}`)).status, 400);
  }
  const method = await callHandler("simulation", endpoint, { method: "POST" });
  assert.equal(method.status, 405);
  assert.equal(method.headers.Allow, "GET");
});

test("Vercel รวม API ข้อมูลตรวจวัดไว้ใน Function เดียวและอยู่ในโควตา Hobby", async () => {
  const config = JSON.parse(await readFile(new URL("../vercel.json", import.meta.url), "utf8"));
  const publicPaths = [
    "/api/dashboard", "/api/rainfall/latest", "/api/river/latest", "/api/system/status",
    "/api/water-level/history", "/api/water-level/latest",
  ];
  for (const source of publicPaths) {
    const rule = config.rewrites.find((entry) => entry.source === source);
    assert.ok(rule, source);
    const destination = new URL(rule.destination, "http://localhost");
    assert.equal(destination.pathname, "/api/monitoring");
    assert.equal(destination.searchParams.get("__monitoring_path"), source);
  }

  const files = await readdir(new URL("../api/", import.meta.url), { recursive: true, withFileTypes: true });
  const functions = files.filter((file) => file.isFile() && file.name.endsWith(".js"));
  assert.ok(functions.length <= 12, `${functions.length} Vercel functions exceeds the Hobby limit`);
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
    ALERT_DRY_RUN: "false",
    LINE_DELIVERY_MODE: "push",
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

test("Vercel serves a synthetic LINE preview and protects the separate test send endpoint", async (context) => {
  const originalEnv = process.env;
  context.after(() => { process.env = originalEnv; });
  const testTarget = "U" + "1".repeat(32);
  process.env = {
    ...originalEnv,
    ALERT_DRY_RUN: "false",
    LINE_CHANNEL_ACCESS_TOKEN: "mock-line-channel-token",
    LINE_TARGET_ID: "U" + "0".repeat(32),
    LINE_TEST_API_KEY: "mock-hosted-test-key",
    LINE_TEST_TARGET_ID: testTarget,
    LINE_PUBLIC_BASE_URL: "https://flood.example.com",
    LINE_TEST_IMAGE_URL: "",
  };
  const pushes = [];
  context.mock.method(globalThis, "fetch", async (input, options) => {
    pushes.push({ url: String(input), method: options.method, body: JSON.parse(options.body) });
    return new Response(null, { status: 200 });
  });

  const query = "?scenario=warning&format=flex";
  const preview = await callHandler("simulation-test", `/api/simulation-test${query}`, { method: "POST" });
  assert.equal(preview.status, 200);
  assert.equal(preview.body.steps[0].waterLevel, 0.7);
  assert.equal(preview.body.flexMessage.type, "flex");
  assert.deepEqual(pushes, []);

  const sendUrl = `/api/simulation-test/send-line${query}`;
  const denied = await callHandler("simulation-test/send-line", sendUrl, {
    method: "POST",
    headers: { host: "flood.example.com", origin: "https://flood.example.com" },
  });
  assert.equal(denied.status, 401);
  assert.deepEqual(pushes, []);

  const sent = await callHandler("simulation-test/send-line", sendUrl, {
    method: "POST",
    headers: { authorization: "Bearer mock-hosted-test-key" },
  });
  assert.equal(sent.status, 200);
  assert.deepEqual(sent.body.flexMessage, preview.body.flexMessage);
  assert.deepEqual(pushes, [{
    url: "https://api.line.me/v2/bot/message/push",
    method: "POST",
    body: { to: testTarget, messages: [preview.body.flexMessage] },
  }]);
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

  const dashboard = await callHandler("monitoring", "/api/monitoring?__monitoring_path=/api/dashboard");
  assert.equal(dashboard.status, 200);
  assert.equal(dashboard.body.status, "partial");
  assert.equal(dashboard.body.water.waterLevel, 0);
  assert.equal(dashboard.headers["Vercel-CDN-Cache-Control"], "no-store");
  const history = await callHandler("monitoring", "/api/water-level/history?stationId=22&hours=24&__monitoring_path=/api/water-level/history");
  assert.equal(history.status, 200);
  assert.equal(history.body.points[0].waterLevel, -0.1);

  const callsBeforeValidation = upstreamCalls;
  const rejected = await callHandler("monitoring", "/api/monitoring?stationId=23&__monitoring_path=/api/water-level/history");
  assert.equal(rejected.status, 400);
  const method = await callHandler("monitoring", "/api/system/status?__monitoring_path=/api/system/status", { method: "POST" });
  assert.equal(method.status, 405);
  assert.equal(method.headers.Allow, "GET");
  const unknown = await callHandler("monitoring", "/api/monitoring?__monitoring_path=/api/alerts/line");
  assert.equal(unknown.status, 404);
  assert.equal(upstreamCalls, callsBeforeValidation);
});
