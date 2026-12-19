import assert from "node:assert/strict";
import { randomBytes, scryptSync } from "node:crypto";
import { Readable } from "node:stream";
import test from "node:test";
import { createAdminApi } from "../server/admin/api.js";
import { createOverflowSimulationApi } from "../server/simulation-api.js";
import { WARNING_CM } from "../src/lib/bangBua.js";

const origin = "https://example.org";
const route = "/api/admin?action=simulation-alerts";
const enable = { op: "enable", revision: null };
const apply = (revision, cm) => ({ op: "apply", revision, sample: `${cm},80,-160,,${WARNING_CM},80,,,,0` });

async function invoke(handler, url, body, headers = {}) {
  const request = Readable.from(body === undefined ? [] : [Buffer.from(JSON.stringify(body))]);
  Object.assign(request, {
    url, method: body === undefined ? "GET" : "POST",
    headers: { origin, host: "example.org", "content-type": "application/json", ...headers },
  });
  const response = {};
  await handler(request, {
    writeHead(status, headers) { Object.assign(response, { status, headers }); return this; },
    end(data) { response.body = JSON.parse(data); },
  });
  return response;
}

async function fixture(t, reply) {
  const username = randomBytes(8).toString("hex");
  const password = randomBytes(16).toString("hex");
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(JSON.stringify([username, password]), salt, 64).toString("hex");
  const env = {
    SIMULATION_ORIGIN: origin, SIMULATION_PASSWORD_HASH: `scrypt-v2:${salt}:${hash}`,
    SIMULATION_SESSION_SECRET: randomBytes(32).toString("hex"), SIMULATION_LINE_ENABLED: "true",
    ALERT_DRY_RUN: "false", LINE_TEST_BROADCAST_ENABLED: "true", LINE_CHANNEL_ACCESS_TOKEN: "stub",
    VERCEL_ENV: "production",
  };
  const now = () => Date.UTC(2026, 11, 15);
  const login = await invoke(createOverflowSimulationApi({ env, now }), "/api/simulation?action=login", { username, password });
  assert.equal(login.body.canSendLine, true);
  const cookie = login.headers["Set-Cookie"].split(";")[0];

  // Only this simulated persistent store and the signed cookie survive each new handler.
  let record = { value: null, etag: null };
  const store = {
    read: t.mock.fn(async () => structuredClone(record)),
    write: async (value, etag) => {
      if (record.etag !== etag) return false;
      record = { value: structuredClone(value), etag: String(Number(etag) + 1) };
      return true;
    },
  };
  const sent = [];
  const getWater = t.mock.fn(() => assert.fail("Simulation should never consult a live station"));
  t.after(() => assert.equal(getWater.mock.callCount(), 0));
  const call = (body, { headers, config, url = route, simulationStore = store } = {}) => {
    const handler = createAdminApi({
      env: { ...env, ...config }, now, simulationStore, getWater,
      requestLine: async (url, options) => {
        sent.push({ url, key: options.headers["X-Line-Retry-Key"], data: JSON.parse(options.body) });
        if (reply) return reply();
        return new Response(null, { headers: { "X-Line-Request-Id": "mock-request" } });
      },
    });
    return invoke(handler, url, body, { cookie, ...headers });
  };
  return { call, store, sent };
}

test("simulation alerts require a signed sender session and same-origin POST", async (t) => {
  const { call, store, sent } = await fixture(t);
  assert.equal((await call(undefined, { headers: { cookie: undefined } })).status, 401);
  assert.equal((await call(enable, { headers: { cookie: "invalid" } })).status, 401);
  assert.equal((await call(enable, { headers: { origin: "https://other.example" } })).status, 403);
  assert.equal((await call(enable, { url: route + "&op=enable" })).status, 400);
  assert.equal((await call(enable, { config: { SIMULATION_LINE_ENABLED: "false" } })).status, 503);
  assert.equal((await call(enable, { simulationStore: null })).status, 503);
  assert.equal(store.read.mock.callCount(), 0);
  assert.equal(sent.length, 0);
});

test("persisted simulation sends only on rising transitions and releases critical exactly at 0.75", async (t) => {
  const { call, sent } = await fixture(t);
  const initial = await call();
  assert.equal(initial.headers["Cache-Control"], "private, no-store");
  assert.equal(initial.body.enabled, false);
  assert.equal((await call(apply(null, 80))).status, 409);
  let { revision } = (await call(enable)).body;
  assert.equal(sent.length, 0);
  for (const [cm, band, triggered] of [
    [WARNING_CM - 1, "normal", false], [WARNING_CM, "warning", true], [79, "warning", false],
    [80, "critical", true], [80, "critical", false], [76, "critical", false], [75, "warning", false],
    [79, "warning", false], [80, "critical", true], [WARNING_CM - 1, "normal", false],
    [89, "critical", true],
  ]) {
    const count = sent.length;
    const result = await call(apply(revision, cm));
    assert.equal(result.status, 200);
    assert.equal(result.body.triggered, triggered);
    assert.equal(sent.length, count + Number(triggered));
    const stored = (await call()).body;
    assert.equal(stored.band, band);
    assert.equal(stored.canalCm, cm);
    assert.equal(stored.revision, result.body.revision);
    if (triggered) {
      assert.equal(stored.last.status, "accepted");
      assert.equal(stored.last.requestId, "mock-request");
      assert.equal(result.body.recorded, true);
      const { url, key, data } = sent.at(-1);
      assert.equal(url, "https://api.line.me/v2/bot/message/broadcast");
      assert.equal(key, stored.revision);
      assert.equal(data.to, undefined);
      assert.equal(data.messages.length, 1);
      assert.equal(data.messages[0].type, "flex");
      assert.match(data.messages[0].altText, /ทดสอบจำลอง/);
      assert.match(JSON.stringify(data.messages[0]), band === "critical" ? /วิกฤต/ : /เฝ้าระวัง/);
    }
    revision = stored.revision;
  }
  assert.equal(new Set(sent.map(({ key }) => key)).size, sent.length);
  const off = await call({ op: "disable", revision });
  assert.equal(off.body.enabled, false);
  assert.equal((await call(apply(off.body.revision, WARNING_CM))).status, 409);
  assert.equal(sent.length, 4);
});

test("concurrent handlers and replayed requests cannot duplicate a crossing", async (t) => {
  const { call, sent } = await fixture(t);
  const { revision } = (await call(enable)).body;
  const command = apply(revision, 80);
  const responses = await Promise.all([call(command), call(command)]);
  assert.deepEqual(responses.map((r) => r.status).sort(), [200, 409]);
  assert.equal((await call(command)).status, 409);
  assert.equal((await call(enable)).status, 409);
  assert.equal(sent.length, 1);
});

test("invalid samples, missing canal and injected recipients never change the state", async (t) => {
  const { call, sent } = await fixture(t);
  const { revision } = (await call(enable)).body;
  const valid = apply(revision, 80);
  for (const body of [
    { op: "apply" }, { ...valid, to: "target" }, { ...valid, sample: "80" },
    apply(revision, ""), apply(revision, 301), apply(revision, "79.9"), apply(revision, "NaN"),
    { ...valid, sample: valid.sample + ",1" },
  ]) assert.equal((await call(body)).status, 400);
  assert.equal((await call()).body.revision, revision);
  assert.equal(sent.length, 0);
});

test("disabled delivery cannot be armed or triggered and can still be switched off", async (t) => {
  const { call, sent } = await fixture(t);
  const config = { ALERT_DRY_RUN: "true" };
  assert.equal((await call(enable, { config })).status, 403);
  const { revision } = (await call(enable)).body;
  for (const disabled of [
    config, { VERCEL_ENV: "preview" }, { LINE_CHANNEL_ACCESS_TOKEN: "" },
    { LINE_TEST_BROADCAST_ENABLED: "false", LINE_LIVE_BROADCAST_ENABLED: "true" },
  ]) {
    assert.equal((await call(undefined, { config: disabled })).body.available, false);
    assert.equal((await call(apply(revision, 80), { config: disabled })).status, 403);
  }
  assert.equal((await call({ op: "disable", revision }, { config })).body.enabled, false);
  assert.equal(sent.length, 0);
});

test("a missing LINE response or receipt write cannot re-arm the same crossing", async (t) => {
  const { call, store, sent } = await fixture(t, () => { throw new Error("Lost connection"); });
  const { revision } = (await call(enable)).body;
  const command = apply(revision, 80);
  const result = await call(command, { simulationStore: {
    ...store, write(value, etag) {
      if (value.last?.status === "unknown") throw new Error("Store unavailable");
      return store.write(value, etag);
    },
  } });
  assert.equal(result.body.last.status, "unknown");
  assert.equal(result.body.recorded, false);
  assert.equal((await call()).body.last.status, "pending");
  assert.equal((await call(command)).status, 409);
  assert.equal((await call(apply(result.body.revision, 81))).body.triggered, false);
  assert.equal(sent.length, 1);
});
