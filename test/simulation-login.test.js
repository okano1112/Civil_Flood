import assert from "node:assert/strict";
import { randomBytes, scryptSync } from "node:crypto";
import { Readable } from "node:stream";
import test from "node:test";
import { createOverflowSimulationApi } from "../server/simulation-api.js";
import { createAdminApi } from "../server/admin/api.js";

const origin = "https://example.org";
const password = randomBytes(15).toString("base64url");
const username = randomBytes(8).toString("hex");
const salt = randomBytes(16).toString("hex");
const env = {
  SIMULATION_ORIGIN: origin,
  SIMULATION_PASSWORD_HASH: `scrypt-v2:${salt}:${scryptSync(JSON.stringify([username, password]), salt, 64).toString("hex")}`,
  SIMULATION_SESSION_SECRET: randomBytes(32).toString("hex"),
};

async function send(api, path, { body, cookie, headers } = {}) {
  const request = Readable.from(body ? [Buffer.from(JSON.stringify(body))] : []);
  request.method = body ? "POST" : "GET";
  request.url = path;
  request.headers = { host: "example.org", origin, cookie, "content-type": "application/json", ...headers };
  const result = {};
  await api(request, {
    writeHead(status, headers) {
      Object.assign(result, { status, headers });
      return this;
    },
    end(payload) { if (payload) result.data = JSON.parse(payload); },
  });
  return result;
}

const endpoint = "/api/simulation";
const login = endpoint + "?action=login";
const session = endpoint + "?action=session";

test("รหัสนำเสนอเข้าได้เฉพาะหน้าจำลองเมื่อ Google ปิดอยู่ คุกกี้หมดอายุและเปลี่ยนคีย์ได้", async () => {
  let now = Date.now();
  const api = createOverflowSimulationApi({ env, now: () => now });
  assert.deepEqual((await send(api, session)).data, { configured: true, authenticated: false });
  assert.equal((await send(api, endpoint)).status, 401);
  assert.equal((await send(api, login, { body: { username, password }, headers: { origin: "https://other.example" } })).status, 403);
  assert.equal((await send(api, login, { body: { username, password, extra: true } })).status, 400);
  assert.equal((await send(api, login, { body: { username, password: "x".repeat(3000) } })).status, 400);
  assert.equal((await send(api, login, { body: { password } })).status, 400);
  assert.equal((await send(api, login, { body: { username: "incorrect", password } })).status, 401);
  const signedIn = await send(api, login, { body: { username, password } });
  assert.equal(signedIn.status, 200);
  assert.deepEqual(signedIn.data, { authenticated: true });
  const header = signedIn.headers["Set-Cookie"];
  for (const part of ["__Host-", "HttpOnly", "Secure", "SameSite=Lax", "Max-Age=7200"]) assert.ok(header.includes(part));
  const cookie = header.split(";")[0];
  assert.equal((await send(api, session, { cookie })).data.authenticated, true);
  assert.equal((await send(api, endpoint + "?stage=15", { cookie })).data.overflowCm, 15);
  assert.equal((await send(api, endpoint, { cookie: cookie + "x" })).status, 401);
  assert.equal((await send(api, endpoint, { cookie: cookie + "; " + cookie })).status, 401);
  const admin = createAdminApi({ env });
  assert.equal((await send(admin, "/api/admin?action=events", { cookie })).status, 503);
  const rotated = createOverflowSimulationApi({ env: { ...env, SIMULATION_SESSION_SECRET: randomBytes(32).toString("hex") } });
  assert.equal((await send(rotated, endpoint, { cookie })).status, 401);
  const logout = await send(api, endpoint + "?action=logout", { body: {}, cookie });
  assert.match(logout.headers["Set-Cookie"], /Max-Age=0/);
  now += 7200000;
  assert.equal((await send(api, endpoint, { cookie })).status, 401);
});

test("รหัสผิดซ้ำจำกัดจำนวนครั้งต่ออินสแตนซ์ และปิดการเข้าสู่ระบบหากยังไม่มีการตั้งค่า", async () => {
  let now = Date.now();
  const api = createOverflowSimulationApi({ env, now: () => now });
  for (let i = 0; i < 5; i++) {
    assert.equal((await send(api, login, { body: { username, password: "invalid" } })).status, 401);
  }
  assert.equal((await send(api, login, { body: { username, password } })).status, 429);
  now += 60000;
  assert.equal((await send(api, login, { body: { username, password } })).status, 200);
  const disabled = createOverflowSimulationApi({ env: { SIMULATION_ORIGIN: origin } });
  assert.equal((await send(disabled, login, { body: { username, password } })).status, 503);
  assert.deepEqual((await send(disabled, session)).data, { configured: false, authenticated: false });
});

test("บัญชีเดี่ยวส่ง LINE ได้เมื่อเปิดสิทธิ์แยกและปิดโหมด Google เท่านั้น การเปลี่ยนสิทธิ์ต้องล็อกอินใหม่", async () => {
  const access = { ...env, SIMULATION_LINE_ENABLED: "true" };
  const api = createOverflowSimulationApi({ env: access });
  const signed = await send(api, login, { body: { username, password } });
  const cookie = signed.headers["Set-Cookie"].split(";")[0];
  assert.equal(signed.data.canSendLine, true);
  assert.equal((await send(api, session, { cookie })).data.canSendLine, true);
  for (const config of [env, { ...access, ADMIN_REQUIRE_LOGIN: "true" }]) {
    const restricted = createOverflowSimulationApi({ env: config });
    assert.equal((await send(restricted, session, { cookie })).data.authenticated, false);
    assert.equal((await send(restricted, login, { body: { username, password } })).data.canSendLine, undefined);
  }
  const legacy = createOverflowSimulationApi({ env: { ...env, SIMULATION_PASSWORD_HASH: env.SIMULATION_PASSWORD_HASH.replace("scrypt-v2:", "scrypt:") } });
  assert.equal((await send(legacy, session)).data.configured, false);
});
