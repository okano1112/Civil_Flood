import assert from "node:assert/strict";
import { applyBangBuaPolicy, WARNING_CM } from "../src/lib/bangBua.js";
import { randomBytes, scryptSync } from "node:crypto";
import { Readable } from "node:stream";
import test from "node:test";
import { createAdminApi } from "../server/admin/api.js";
import { createOverflowSimulationApi } from "../server/simulation-api.js";
import { createSimulationTestApi } from "../simulation-test/api.js";

const origin = "https://civil-flood.vercel.app";
const ownerEmail = "owner@example.org";
const idempotencyKey = "81a87b20-d861-4f2f-ba24-bb59168ae45e";
const env = {
  ADMIN_REQUIRE_LOGIN: "true",
  ADMIN_OWNER_EMAIL: ownerEmail,
  ALERT_DRY_RUN: "false",
  LINE_TEST_BROADCAST_ENABLED: "true",
  LINE_CHANNEL_ACCESS_TOKEN: "fixture-token",
};

function fixture({ role = "owner", config = env, overrides, getWater, now, reply } = {}) {
  const calls = [];
  const user = role ? {
    id: "1af562de-189b-494b-baab-a4bf83de906c", email: role === "owner" ? ownerEmail : "member@example.org", role,
  } : null;
  const store = {
    configured: true,
    listEvents: async (parameters) => {
      calls.push(["list", parameters]);
      return [{ created_at: "2026-12-14T06:00:00Z", kind: "broadcast", actor_email: "=TEST", status: "accepted" }];
    },
    listMembers: async () => [{ email: "member@example.org", role: "viewer" }],
    setMember: async ({ email, role }) => ({ email, role }),
    getBroadcastSetting: async () => true,
    setBroadcastSetting: async ({ enabled }) => enabled,
    reserveBroadcast: async (input) => {
      calls.push(["reserve", input]);
      return { claimed: true, event: { status: "pending" }, lease: "test-lease", message: input.message };
    },
    completeBroadcast: async (input) => { calls.push(["complete", input]); },
    ...overrides,
  };
  const handler = createAdminApi({
    env: config, getWater, now,
    store,
    auth: {
      configured: true, origin, authenticate: async () => user,
      sameOrigin: (request) => request.headers.origin === origin,
    },
    getHistory: async (hours) => ({
      value: {
        stationId: "22", hours: Number(hours), source: "popnix", unit: "m", verticalDatum: "MSL",
        points: [{ measuredAt: "2026-12-14T06:00:00Z", waterLevel: -0.1, min: null, max: null }],
      },
    }),
    requestLine: async (url, options) => {
      calls.push(["send", url, options.headers["X-Line-Retry-Key"], JSON.parse(options.body)]);
      if (reply) return reply();
      return new Response(null, { status: 200, headers: { "X-Line-Request-Id": "test-request" } });
    },
  });

  const call = (action, options = {}) => invoke(handler, `/api/admin?action=${action}`, options);
  return { calls, call };
}

async function invoke(handler, url, { method = "GET", headers = {}, body } = {}) {
  const request = Readable.from(body === undefined ? [] : [Buffer.from(JSON.stringify(body))]);
  Object.assign(request, { url, method, headers: {
    origin, host: new URL(origin).host,
    ...(body === undefined ? {} : { "content-type": "application/json" }), ...headers,
  } });
  const result = {};
  await handler(request, {
    writeHead(status, headers) { Object.assign(result, { status, headers }); return this; },
    end(body) {
      result.body = result.headers["Content-Type"]?.includes("json") ? JSON.parse(body) : body;
    },
  });
  return result;
}

test("Admin requires a session and enforces viewer and owner permissions", async () => {
  const guest = fixture({ role: null });
  assert.deepEqual((await guest.call("session")).body, { user: null, broadcastEnabled: false });
  assert.equal((await guest.call("events")).status, 401);
  const viewer = fixture({ role: "viewer" });
  assert.equal((await viewer.call("events")).status, 200);
  assert.equal((await viewer.call("measurements")).status, 200);
  assert.equal((await viewer.call("members")).status, 403);
  assert.equal((await viewer.call("broadcast", { method: "POST" })).status, 403);
  const owner = fixture();
  assert.equal((await owner.call("members")).body.members[0].protected, true);
  const changeOwner = await owner.call("members", { method: "POST", body: { email: ownerEmail, role: null } });
  assert.equal(changeOwner.status, 403);
  const paused = await owner.call("settings", { method: "POST", body: { broadcastEnabled: false } });
  assert.equal(paused.body.broadcastEnabled, false);
});

test("Admin records a stable Flex request before Broadcast and logs LINE acceptance", async () => {
  const { call, calls } = fixture({ role: "operator" });
  const action = "broadcast&scenario=warning&format=flex";
  const card = await call("preview&scenario=warning");
  assert.equal(card.status, 200);
  assert.match(card.body.flexMessage.altText, /ทดสอบจำลอง/);
  const headers = { "idempotency-key": idempotencyKey, "x-bimclub-preview": card.body.previewId };
  assert.equal((await call(action, { method: "POST", headers: { ...headers, origin: "https://example.org" } })).status, 403);
  assert.equal(calls.length, 0);
  const response = await call(action, { method: "POST", headers });
  assert.deepEqual(response.body, { status: "accepted", requestId: "test-request" });
  assert.deepEqual(calls.map(([kind]) => kind), ["reserve", "send", "complete"]);
  assert.deepEqual(calls[0][1].message, card.body.flexMessage);
  assert.equal(calls[0][1].actor.email, "member@example.org");
  assert.deepEqual(calls[1].slice(1), [
    "https://api.line.me/v2/bot/message/broadcast", idempotencyKey, { messages: [calls[0][1].message] },
  ]);
  assert.equal(calls[2][1].status, "accepted");
});

test("Admin report filters in Thai time, protects CSV cells and retains negative water levels", async () => {
  const { call, calls } = fixture({ role: "viewer" });
  const events = await call("events&from=2026-12-14&to=2026-12-14&format=csv");
  assert.equal(events.status, 200);
  assert.equal(events.headers["Cache-Control"], "private, no-store");
  assert.match(events.body, /"'=TEST"/);
  assert.deepEqual(calls[0][1], {
    from: "2026-12-13T17:00:00.000Z", to: "2026-12-14T17:00:00.000Z", status: undefined, limit: 501, offset: 0,
  });
  assert.equal((await call("events&from=2026-02-30")).status, 400);
  const measurements = await call("measurements&hours=72&format=csv");
  assert.match(measurements.body, /,-0\.1,/);
  assert.match(measurements.body, /"popnix"/);
});

test("Admin cutover retires hosted shared-link access while leaving the public preview available", async () => {
  const api = createSimulationTestApi({ env, hosted: true, requestLine: () => assert.fail("Unexpected LINE request") });
  assert.deepEqual((await invoke(api, "/api/simulation-test?action=broadcast-admin")).body, {
    authorized: false, adminRequired: true,
  });
  assert.equal((await invoke(api, "/api/simulation-test?action=broadcast&scenario=warning&format=flex", { method: "POST" })).status, 403);
  assert.equal((await invoke(api, "/api/simulation-test?scenario=warning&format=flex", { method: "POST" })).body.flexMessage.type, "flex");
});

const asOf = Date.parse("2026-12-14T06:00:00Z");
const observation = applyBangBuaPolicy({
  stationId: "22", source: "popnix", online: true, dataStatus: "fresh",
  unit: "m", verticalDatum: "MSL",
  waterLevel: 0.88, warningLevel: 0.8, criticalLevel: 1, bankLevel: 0.8, bedLevel: -1.2,
  measuredAt: new Date(asOf - 60000).toISOString(), freshUntil: new Date(asOf + 60000).toISOString(),
});
const liveConfig = { ...env, LINE_LIVE_BROADCAST_ENABLED: "true" };

async function standaloneLine(localSimulation = false) {
  const username = randomBytes(10).toString("hex");
  const password = randomBytes(20).toString("hex");
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(JSON.stringify([username, password]), salt, 64).toString("hex");
  const config = {
    ...env, ADMIN_REQUIRE_LOGIN: "false", SIMULATION_LINE_ENABLED: "true",
    SIMULATION_PASSWORD_HASH: `scrypt-v2:${salt}:${hash}`, SIMULATION_SESSION_SECRET: randomBytes(32).toString("hex"),
  };
  const host = localSimulation ? { host: "localhost:5173", origin: "http://localhost:5173" } : {};
  const options = { env: config, now: () => asOf, localSimulation };
  const signed = await invoke(createOverflowSimulationApi(options), "/api/simulation?action=login", {
    method: "POST", body: { username, password }, headers: host,
  });
  assert.equal(signed.body.canSendLine, true);
  const cookie = signed.headers["Set-Cookie"].split(";")[0];
  const sent = [];
  function server(overrides = {}) {
    const api = createAdminApi({
      ...options, env: { ...config, ...overrides }, getWater: async () => observation,
      requestLine: async (url, { body, headers }) => {
        sent.push([url, JSON.parse(body), headers["X-Line-Retry-Key"]]);
        return new Response(null, { status: 200, headers: { "X-Line-Request-Id": "mock-request" } });
      },
    });
    return (action, method = "GET", headers = {}) => invoke(api, "/api/admin?action=" + action, {
      method, headers: { ...host, cookie, ...headers },
    });
  }
  return { server, sent };
}

test("username login grants only opted-in LINE actions with the same checked preview and explicit POST", async () => {
  const { server, sent } = await standaloneLine();
  const call = server();
  const preview = "preview&scenario=warning";
  const send = "broadcast&scenario=warning&format=flex";
  assert.deepEqual((await call("session")).body, { googleEnabled: false, user: null, broadcastEnabled: false });
  for (const action of ["events", "members", "settings", "measurements"]) {
    assert.equal((await call(action)).status, 503);
  }
  assert.equal((await call(preview, "GET", { cookie: undefined })).status, 401);
  const { body: card } = await call(preview);
  assert.equal(card.deliveryConfigured, true);
  assert.match(card.flexMessage.altText, /ทดสอบจำลอง/);
  assert.equal(card.flexMessage.contents.footer.contents[0].action.uri, origin + "/water");
  const headers = { "idempotency-key": idempotencyKey, "x-bimclub-preview": card.previewId };
  assert.equal((await call(send)).status, 405);
  assert.equal((await call(send, "POST", { ...headers, origin: "https://elsewhere.example" })).status, 403);
  assert.equal((await call(send, "POST", { ...headers, cookie: "no-session" })).status, 401);
  assert.equal((await call(send, "POST", { ...headers, "x-bimclub-preview": undefined })).status, 409);
  assert.equal((await call(send.replace("warning", "overflow"), "POST", headers)).status, 409);
  assert.equal((await call("broadcast&scenario=live&format=flex", "POST", headers)).status, 403);
  for (const overrides of [
    { ADMIN_REQUIRE_LOGIN: "true" }, { SIMULATION_LINE_ENABLED: "false" }, { ALERT_DRY_RUN: "true" },
    { LINE_TEST_BROADCAST_ENABLED: "false" }, { LINE_CHANNEL_ACCESS_TOKEN: "" }, { VERCEL_ENV: "preview" },
  ]) {
    assert.equal((await server(overrides)(send, "POST", headers)).status, 503);
  }
  assert.equal(sent.length, 0);
  assert.deepEqual((await call(send, "POST", headers)).body, { status: "accepted", requestId: "mock-request" });
  assert.deepEqual(sent, [["https://api.line.me/v2/bot/message/broadcast", { messages: [card.flexMessage] }, idempotencyKey]]);
});

test("local username sessions can confirm signed Debug samples and live readings only with the right keys", async () => {
  const { server, sent } = await standaloneLine(true);
  const call = server({ LINE_LIVE_BROADCAST_ENABLED: "true" });
  const debug = "&scenario=debug&sample=120,80,-120,,60,90,288,280,182,400";
  const { body: sample } = await call("preview" + debug);
  const { body: liveCard } = await call("preview&scenario=live");
  assert.equal(sample.deliveryConfigured, true);
  assert.equal(liveCard.deliveryConfigured, true);
  const headers = { "idempotency-key": idempotencyKey, "x-bimclub-preview": sample.previewId };
  const liveHeaders = { ...headers, "x-bimclub-preview": liveCard.previewId };
  const debugAction = "broadcast&format=flex" + debug;
  const liveAction = "broadcast&format=flex&scenario=live";
  assert.equal((await call(debugAction, "POST", headers)).status, 409);
  assert.equal((await call(liveAction, "POST", liveHeaders)).status, 409);
  assert.equal(sent.length, 0);
  assert.equal((await call(debugAction, "POST", { ...headers, "x-bimclub-debug": sample.proof })).status, 200);
  assert.equal((await call(liveAction, "POST", { ...liveHeaders, "idempotency-key": liveCard.operationId })).status, 200);
  assert.equal(sent.length, 2);
  assert.deepEqual(sent[0][1].messages, [sample.flexMessage]);
  assert.deepEqual(sent[1][1].messages, [liveCard.flexMessage]);
  assert.equal(sent[1][2], liveCard.operationId);
});

const live = (options = {}) => fixture({
  config: liveConfig, now: () => asOf, getWater: async () => observation, ...options,
});
const submit = (call, card, extra = {}) => call("broadcast&scenario=live&format=flex", {
  method: "POST", headers: { "idempotency-key": card.operationId, "x-bimclub-preview": card.previewId, ...extra },
});

test("admin binds a real card to the checked station observation, level, time and preview", async () => {
  for (const [waterLevel, waterStatus, title] of [
    [0.05, "normal", "รายงานระดับน้ำล่าสุด"], [WARNING_CM / 100, "warning", "แจ้งเตือนระดับน้ำสูง"],
    [0.8, "critical", "แจ้งเตือนสถานะวิกฤต"], [1, "critical", "แจ้งเตือนสถานะวิกฤต"],
  ]) {
    const { calls, call } = live({ getWater: async () => ({ ...observation, waterLevel, waterStatus }) });
    const { body: card } = await call("preview&scenario=live");
    assert.equal(card.deliveryConfigured, true);
    assert.equal(card.flexMessage.contents.header.contents.at(-1).text, title);
    assert.equal(card.flexMessage.contents.footer.contents[0].action.uri, origin + "/water");
    const [art, sign] = card.flexMessage.contents.hero.contents[1].contents;
    assert.equal(sign.contents[0].url, origin + "/spu-logo.png");
    assert.equal(art.url, origin + "/line/bang-bua.jpg");
    assert.ok(!JSON.stringify(card.flexMessage).includes("[ทดสอบจำลอง]"));
    assert.match(card.operationId, /^[\da-f-]{36}$/);
    assert.equal(calls.length, 0);
    assert.equal((await submit(call, card)).status, 200);
    assert.deepEqual(calls.map(([kind]) => kind), ["reserve", "send", "complete"]);
    assert.equal(calls[1][2], card.operationId);
    assert.deepEqual(calls[1][3], { messages: [card.flexMessage] });
  }
});

test("the live preview and delivery preserve the falling critical band only with matching prior status", async () => {
  const falling = applyBangBuaPolicy({ ...observation, waterLevel: 0.78 }, "critical");
  let reading = falling;
  const { call, calls } = live({ getWater: async () => reading });
  const { body: card } = await call("preview&scenario=live");
  assert.match(card.label, /วิกฤต/);
  assert.match(JSON.stringify(card.flexMessage), /คงสถานะจากการวัดก่อนหน้า/);
  reading = { ...falling, previousWaterStatus: "warning" };
  assert.equal((await submit(call, card)).status, 409);
  assert.equal(calls.length, 0);
  reading = falling;
  assert.equal((await submit(call, card)).status, 200);
  reading = applyBangBuaPolicy({ ...observation, waterLevel: 0.75 }, "critical");
  assert.match((await call("preview&scenario=live")).body.label, /เฝ้าระวัง/);
});

test("wrong station, stale, inconsistent or simulated measurements never become real cards", async () => {
  for (const changes of [
    { stationId: "21" }, { dataStatus: "stale" }, { isStale: true }, { online: false },
    { freshUntil: new Date(asOf).toISOString() }, { measuredAt: new Date(asOf + 1000).toISOString() },
    { measuredAt: new Date(asOf - 1200000).toISOString() }, { waterStatus: "normal" },
    { source: "simulation" }, { unit: "cm" }, { verticalDatum: null }, { waterLevel: NaN },
    { criticalLevel: WARNING_CM / 100 }, { warningLevel: null }, { warningLevel: -99 }, { freshUntil: null },
    { warningLevel: 0.8, criticalLevel: 1, waterStatus: "warning" },
  ]) {
    const { calls, call } = live({ getWater: async () => ({ ...observation, ...changes }) });
    assert.equal((await call("preview&scenario=live")).status, 409);
    assert.equal((await submit(call, { operationId: idempotencyKey })).status, 409);
    assert.equal(calls.length, 0);
  }
});

test("changed reading, incorrect key, invalid preview and a stale reservation cannot send", async () => {
  let reading = observation;
  let when = asOf;
  const { call, calls } = live({
    now: () => when,
    getWater: async () => reading,
    overrides: {
      reserveBroadcast: async ({ message }) => {
        when += 60000;
        return { claimed: true, lease: "fixture", message };
      },
    },
  });
  const { body } = await call("preview&scenario=live");
  assert.equal((await submit(call, body, { "idempotency-key": idempotencyKey })).status, 409);
  assert.equal((await submit(call, body, { "x-bimclub-preview": undefined })).status, 409);
  reading = { ...observation, waterLevel: 0.9 };
  assert.equal((await submit(call, body)).status, 409);
  const next = await call("preview&scenario=live");
  assert.equal(next.body.operationId, body.operationId);
  assert.notEqual(next.body.previewId, body.previewId);
  assert.equal((await submit(call, next.body)).status, 409);
  assert.deepEqual(calls.map(([kind]) => kind), ["complete"]);
});

test("private previews, live opt-in, deployment environment and server pause gate sending", async () => {
  for (const role of [null, "viewer"]) {
    const { call } = live({ role });
    assert.equal((await call("preview&scenario=live")).status, role ? 403 : 401);
  }
  for (const config of [env, { ...liveConfig, VERCEL_ENV: "preview" }, { ...liveConfig, ALERT_DRY_RUN: "true" }]) {
    const { calls, call } = live({ config });
    const { body } = await call("preview&scenario=live");
    assert.equal(body.deliveryConfigured, false);
    assert.ok([403, 503].includes((await submit(call, body)).status));
    assert.equal(calls.length, 0);
  }
  const { call, calls } = live({ overrides: { reserveBroadcast: async () => { throw Object.assign(new Error("paused"), { code: "broadcast_paused" }); } } });
  assert.equal((await submit(call, (await call("preview&scenario=live")).body)).status, 409);
  assert.equal(calls.length, 0);
});

test("receipt survives history outage and an accepted or busy reservation does not resend", async () => {
  const { calls, call } = live({ overrides: { completeBroadcast: async () => { throw new Error("offline"); } } });
  const { body } = await call("preview&scenario=live");
  assert.deepEqual((await submit(call, body)).body, { status: "accepted", requestId: "test-request", historyPending: true });
  assert.equal(calls.filter(([kind]) => kind === "send").length, 1);
  for (const status of ["accepted", "pending", "rejected"]) {
    const previous = live({ overrides: {
      reserveBroadcast: async () => ({ claimed: false, event: { status, line_request_id: "original" } }),
    } });
    const result = await submit(previous.call, body);
    assert.equal(result.status, status === "accepted" ? 200 : 409);
    if (status === "accepted") assert.equal(result.body.requestId, "original");
    assert.equal(previous.calls.length, 0);
  }
});

test("admin distinguishes quota, throttling, uncertain outcomes and LINE duplicate acceptance", async () => {
  for (const [reply, status, outcome] of [
    [() => Response.json({ message: "You have reached your monthly limit." }, { status: 429 }), 429, "rejected"],
    [() => new Response(null, { status: 429 }), 429, "rejected"],
    [() => new Response(null, { status: 500 }), 502, "unknown"],
    [() => { throw new Error("offline"); }, 502, "unknown"],
    [() => new Response(null, { status: 409, headers: { "X-Line-Accepted-Request-Id": "original" } }), 200, "accepted"],
  ]) {
    const { calls, call } = live({ reply });
    const result = await submit(call, (await call("preview&scenario=live")).body);
    assert.equal(result.status, status);
    assert.equal(calls.at(-1)[1].status, outcome);
    if (status === 200) assert.equal(result.body.requestId, "original");
    else assert.equal(result.body.retryable, outcome === "unknown");
  }
});

test("a transient database failure retries only the result write, never the LINE broadcast", async () => {
  let writes = 0;
  const { call, calls } = live({
    overrides: { completeBroadcast: async () => {
      if (++writes === 1) throw Object.assign(new Error("offline"), { status: 503 });
    } },
  });
  const result = await submit(call, (await call("preview&scenario=live")).body);
  assert.equal(writes, 2);
  assert.equal(calls.filter(([kind]) => kind === "send").length, 1);
  assert.deepEqual(result.body, { status: "accepted", requestId: "test-request" });
});

test("admin test cards require the exact preview and do not accept browser-provided contents", async () => {
  const { call, calls } = fixture();
  const action = "broadcast&scenario=overflow&format=flex";
  const headers = { "idempotency-key": idempotencyKey };
  assert.equal((await call(action, { method: "POST", headers })).status, 409);
  headers["x-bimclub-preview"] = (await call("preview&scenario=warning")).body.previewId;
  assert.equal((await call(action, { method: "POST", headers })).status, 409);
  headers["x-bimclub-preview"] = (await call("preview&scenario=overflow")).body.previewId;
  assert.equal((await call(action, { method: "POST", headers: { ...headers, "content-length": "100" } })).status, 400);
  assert.equal(calls.length, 0);
});

test("debug preview requires a sender role and sends only the signed test payload to the audit store and LINE", async () => {
  let clock = 1_785_000_000_000;
  const { call, calls } = fixture({ role: "operator", now: () => clock });
  const query = "&scenario=debug&sample=120,80,-120,,60,90,288,280,182,400";
  const preview = "preview" + query;
  const action = "broadcast&format=flex" + query;
  for (const role of [null, "viewer"]) {
    const f = fixture({ role });
    assert.equal((await f.call(preview)).status, role ? 403 : 401);
    assert.equal((await f.call(action, { method: "POST" })).status, role ? 403 : 401);
    assert.equal(f.calls.length, 0);
  }
  assert.equal((await call(preview + "&sample=0")).status, 400);
  assert.equal((await call(preview.replace("debug", "live"))).status, 400);
  const { body: card } = await call(preview);
  assert.equal(card.deliveryConfigured, true);
  assert.equal(card.scenario, "debug");
  assert.match(card.flexMessage.altText, /^\[ทดสอบจำลอง\] BimClub Debug/);
  assert.equal(card.operationId, undefined);
  const headers = { "idempotency-key": idempotencyKey, "x-bimclub-preview": card.previewId };
  assert.equal((await call(action, { method: "POST", headers })).status, 409);
  headers["x-bimclub-debug"] = card.proof;
  assert.equal((await call(action.replace("120,80", "121,80"), { method: "POST", headers })).status, 409);
  assert.equal((await call(action, { method: "POST", headers: { ...headers, origin: "https://example.org" } })).status, 403);
  clock = card.expires;
  assert.equal((await call(action, { method: "POST", headers })).status, 409);
  assert.equal(calls.length, 0);

  const refreshed = (await call(preview)).body;
  headers["x-bimclub-debug"] = refreshed.proof;
  assert.equal(refreshed.previewId, card.previewId);
  assert.equal((await call(action, { method: "POST", headers })).body.status, "accepted");
  assert.deepEqual(calls.map(([kind]) => kind), ["reserve", "send", "complete"]);
  assert.equal(calls[0][1].scenario, "overflow");
  assert.deepEqual(calls[0][1].message, card.flexMessage);
  assert.deepEqual(calls[1][3], { messages: [card.flexMessage] });

  const liveOnly = fixture({ config: { ...env, LINE_LIVE_BROADCAST_ENABLED: "true", LINE_TEST_BROADCAST_ENABLED: "false" } });
  assert.equal((await liveOnly.call(preview)).body.deliveryConfigured, false);
  assert.equal((await liveOnly.call(action, { method: "POST", headers })).status, 403);
  assert.equal(liveOnly.calls.length, 0);
});
