import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
import { createAdminAuth } from "../server/admin/auth.js";

const origin = "https://civil-flood.vercel.app";
const host = "civil-flood.vercel.app";
const provider = "https://bimclub-demo.supabase.co";
const id = "9f61dd4b-4997-46e6-b509-9ee3ec45f321";
const email = "staff@example.com";
const env = {
  SUPABASE_URL: provider,
  SUPABASE_PUBLISHABLE_KEY: "public-key-for-tests",
  SUPABASE_SECRET_KEY: "server-only-test-key-with-enough-bytes",
};
const verifiedUser = {
  id,
  email: "Staff@example.com",
  email_confirmed_at: "2026-12-14T01:00:00Z",
  identities: [{ provider: "google", identity_data: { email, email_verified: true } }],
};

function fixture(options = {}) {
  let role = options.role === null ? null : options.role ?? "operator";
  let now = Date.parse("2026-12-14T04:00:00Z");
  const calls = [];
  const admin = createAdminAuth({
    env: options.env ?? env,
    now: () => now,
    findMember: async (account) => account === email ? role : null,
    request: async (url, request) => {
      calls.push({ url: url.href, request });
      if (url.pathname === "/auth/v1/token") {
        return Response.json({ access_token: "test-auth-token", refresh_token: "test-refresh-token" });
      }
      return Response.json(options.user ?? verifiedUser);
    },
  });
  return {
    admin, calls,
    setRole(value) { role = value; },
    advance(seconds) { now += seconds * 1000; },
  };
}

async function invoke(handler, options) {
  const received = {};
  const response = {
    writeHead(status, headers) {
      Object.assign(received, { status, headers });
      return this;
    },
    end(body) { received.body = body ? JSON.parse(body) : null; },
  };
  await handler({ method: "POST", headers: { host, origin }, ...options }, response);
  return received;
}

function cookieValue(cookie) {
  return cookie.split(";", 1)[0];
}

async function startLogin(admin) {
  const login = await invoke(admin.login);
  assert.equal(login.status, 303);
  const [oauthCookie] = login.headers["Set-Cookie"];
  return { login, oauthCookie };
}

async function finishLogin(admin, oauthCookie, code = "code-from-google") {
  return invoke(admin.callback, {
    method: "GET", url: `/api/admin?action=callback&code=${code}`,
    headers: { host, cookie: cookieValue(oauthCookie) },
  });
}

test("admin signs in with Google PKCE and uses only an HttpOnly application session afterward", async () => {
  const f = fixture();
  const { login, oauthCookie } = await startLogin(f.admin);
  const authorize = new URL(login.headers.Location);
  assert.equal(authorize.origin, provider);
  assert.equal(authorize.pathname, "/auth/v1/authorize");
  assert.equal(authorize.searchParams.get("provider"), "google");
  assert.equal(authorize.searchParams.get("redirect_to"), `${origin}/api/admin?action=callback`);
  assert.equal(authorize.searchParams.get("code_challenge_method"), "s256");
  assert.match(oauthCookie, /^__Host-bimclub-admin-oauth=.+; Path=\/; HttpOnly; SameSite=Lax; Max-Age=600; Secure$/);
  assert.equal(login.headers["Cache-Control"], "no-store");

  const completed = await finishLogin(f.admin, oauthCookie);
  assert.equal(completed.headers.Location, "/admin");
  const [clearedFlow, appSession] = completed.headers["Set-Cookie"];
  assert.match(clearedFlow, /Max-Age=0/);
  assert.match(appSession, /^__Host-bimclub-admin-session=.+; Path=\/; HttpOnly; SameSite=Lax; Max-Age=28800; Secure$/);
  assert.doesNotMatch(appSession, /test-auth-token|test-refresh-token/);
  assert.equal(f.calls.length, 2);
  const [exchange, getUser] = f.calls;
  const body = JSON.parse(exchange.request.body);
  assert.equal(exchange.url, `${provider}/auth/v1/token?grant_type=pkce`);
  assert.equal(body.auth_code, "code-from-google");
  assert.equal(createHash("sha256").update(body.code_verifier).digest("base64url"), authorize.searchParams.get("code_challenge"));
  assert.equal(getUser.url, `${provider}/auth/v1/user`);
  assert.equal(getUser.request.headers.Authorization, "Bearer test-auth-token");

  const authenticated = { headers: { host, cookie: cookieValue(appSession) } };
  assert.deepEqual(await f.admin.authenticate(authenticated), { id, email, role: "operator" });
  f.setRole("viewer");
  assert.equal((await f.admin.authenticate(authenticated)).role, "viewer");
  f.setRole(null);
  assert.equal(await f.admin.authenticate(authenticated), null);
  assert.equal(f.calls.length, 2);
});

test("admin callback denies unlisted, unverified and unrelated identities", async () => {
  const denied = [
    { role: null },
    { user: { ...verifiedUser, email_confirmed_at: null } },
    { user: { ...verifiedUser, identities: [
      { provider: "email", identity_data: { email, email_verified: true } },
    ] } },
    { user: { ...verifiedUser, identities: [
      { provider: "google", identity_data: { email, email_verified: false } },
    ] } },
    { user: { ...verifiedUser, identities: [
      { provider: "google", identity_data: { email: "other@example.com", email_verified: true } },
    ] } },
  ];
  for (const options of denied) {
    const { admin } = fixture(options);
    const { oauthCookie } = await startLogin(admin);
    const completed = await finishLogin(admin, oauthCookie);
    assert.equal(completed.headers.Location, "/admin?auth=denied");
    assert.equal(completed.headers["Set-Cookie"].length, 1);
  }
});

test("admin rejects foreign origins, invalid cookies and expired credentials", async () => {
  const f = fixture();
  const { oauthCookie } = await startLogin(f.admin);
  assert.equal((await invoke(f.admin.login, { headers: { host, origin: "https://other.example" } })).status, 403);
  assert.equal((await invoke(f.admin.logout, { headers: { host, origin: "https://other.example" } })).status, 403);
  assert.equal((await invoke(f.admin.login, { method: "GET" })).status, 405);
  assert.equal((await finishLogin(f.admin, oauthCookie, "valid&code=duplicate")).headers.Location, "/admin?auth=expired");
  f.advance(600);
  assert.equal((await finishLogin(f.admin, oauthCookie)).headers.Location, "/admin?auth=expired");
  assert.equal(f.calls.length, 0);

  const { oauthCookie: refreshed } = await startLogin(f.admin);
  const completed = await finishLogin(f.admin, refreshed);
  const credential = cookieValue(completed.headers["Set-Cookie"][1]);
  assert.equal(await f.admin.authenticate({ headers: { host: "another.vercel.app", cookie: credential } }), null);
  assert.equal(await f.admin.authenticate({ headers: { host, cookie: `${credential}x` } }), null);
  assert.equal(await f.admin.authenticate({ headers: { host, cookie: `${credential}; ${credential}` } }), null);
  f.advance(28800);
  assert.equal(await f.admin.authenticate({ headers: { host, cookie: credential } }), null);
  const loggedOut = await invoke(f.admin.logout);
  assert.equal(loggedOut.status, 200);
  assert.deepEqual(loggedOut.body, { ok: true });
  assert.ok(loggedOut.headers["Set-Cookie"].every((header) => header.includes("Max-Age=0")));
});

test("admin auth requires server configuration and allows explicit local development", async () => {
  const noConfig = fixture({ env: { ...env, SUPABASE_SECRET_KEY: undefined } });
  assert.equal(noConfig.admin.configured, false);
  assert.equal((await invoke(noConfig.admin.login)).headers.Location, "/admin?auth=unavailable");
  const publicSecret = fixture({ env: { ...env, SUPABASE_PUBLISHABLE_KEY: env.SUPABASE_SECRET_KEY } });
  assert.equal(publicSecret.admin.configured, false);
  const local = fixture({ env: { ...env, ADMIN_ORIGIN: "http://127.0.0.1:5183" } });
  const response = await invoke(local.admin.login, {
    headers: { host: "127.0.0.1:5183", origin: "http://127.0.0.1:5183" },
  });
  assert.equal(response.status, 303);
  assert.doesNotMatch(response.headers["Set-Cookie"][0], /__Host-|; Secure/);
  const remoteHttp = fixture({ env: { ...env, ADMIN_ORIGIN: "http://other.example" } });
  assert.equal(remoteHttp.admin.configured, false);
});
