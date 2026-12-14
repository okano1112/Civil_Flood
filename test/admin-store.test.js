import test from "node:test";
import assert from "node:assert/strict";
import { createAdminStore, normalizeAdminEmail } from "../server/admin/store.js";

const id = "420de56a-1a80-4d70-8635-e4c05304e35f";
const lease = "ff2f2bf9-6d1d-4a36-807e-a695609af262";
const actor = { id: "abd2e3d4-43ce-4192-bec1-5c19a8c25c07", email: "เจ้าหน้าที่@example.com", role: "operator" };
const staff = { ...actor, email: "Staff@Example.com" };
const message = { type: "flex", altText: "ข้อความทดสอบ", contents: { type: "bubble" } };
const event = { id, kind: "broadcast", actor_email: "staff@example.com", scenario: "warning", status: "pending" };
const environment = { SUPABASE_URL: "https://example.supabase.co", SUPABASE_SECRET_KEY: "sb_secret_example" };

function mockStore(responses, env = environment) {
  const calls = [];
  const store = createAdminStore({
    env,
    async request(url, options) {
      calls.push({ url, options });
      assert.ok(responses.length);
      const next = responses.shift();
      return next instanceof Response ? next : Response.json(next);
    },
  });
  return { store, calls };
}

test("admin data only uses the configured REST origin and keeps the secret server-side", async () => {
  const { store, calls } = mockStore([[{ email: "staff@example.com", role: "viewer" }]]);
  assert.equal(store.configured, true);
  assert.equal(await store.findMember(" Staff@Example.COM "), "viewer");
  const [{ url, options }] = calls;
  assert.equal(url.origin, "https://example.supabase.co");
  assert.equal(url.pathname, "/rest/v1/bimclub_admin_members");
  assert.equal(url.searchParams.get("email"), "eq.staff@example.com");
  assert.equal(options.headers.apikey, environment.SUPABASE_SECRET_KEY);
  assert.equal(options.headers.Authorization, undefined);
  assert.equal(options.redirect, "error");
  assert.equal(options.cache, "no-store");
  assert.ok(options.signal instanceof AbortSignal);
  assert.equal(await store.findMember("someone@example.com,role.eq.owner"), null);
  assert.equal(calls.length, 1);
  assert.equal(normalizeAdminEmail("Someone+Admin@example.com"), "someone+admin@example.com");

  const legacy = { SUPABASE_URL: "https://example.supabase.co", SUPABASE_SERVICE_ROLE_KEY: "legacy.example.key" };
  const legacyStore = mockStore([[]], legacy);
  assert.deepEqual(await legacyStore.store.listMembers(), []);
  assert.equal(legacyStore.calls[0].options.headers.Authorization, "Bearer legacy.example.key");

  for (const SUPABASE_URL of ["https://name:password@example.supabase.co", "https://example.supabase.co/not-root",
    "http://example.supabase.co", "https://example.supabase.co/?route=untrusted", "https://example.supabase.co/#fragment"]) {
    const disabled = mockStore([], { ...environment, SUPABASE_URL });
    assert.equal(disabled.store.configured, false);
    await assert.rejects(disabled.store.listMembers(), { status: 503 });
    assert.equal(disabled.calls.length, 0);
  }
});

test("membership writes use the audit RPC and event reports filter inclusively from and exclusively to", async () => {
  const { store, calls } = mockStore([
    { email: "viewer@example.com", role: "viewer" },
    { email: "viewer@example.com", role: null },
    [{ ...event, lease, actor_id: staff.id, message }],
    [],
  ]);
  const contact = "Viewer@example.com";
  assert.deepEqual(await store.setMember({ email: contact, role: "viewer", actor: staff }), {
    email: "viewer@example.com", role: "viewer",
  });
  assert.deepEqual(await store.setMember({ email: contact, role: null, actor: staff }), {
    email: "viewer@example.com", role: null,
  });
  assert.deepEqual(calls.map(({ url }) => url.pathname), [
    "/rest/v1/rpc/bimclub_set_admin_member", "/rest/v1/rpc/bimclub_set_admin_member",
  ]);
  assert.deepEqual(JSON.parse(calls[0].options.body), {
    p_email: "viewer@example.com", p_role: "viewer", p_actor_id: staff.id, p_actor_email: "staff@example.com",
  });
  await assert.rejects(store.setMember({ email: contact, role: "superuser", actor: staff }), { status: 400 });
  const [row] = await store.listEvents({
    from: "2026-12-14T00:00:00.000Z", to: "2026-12-15T00:00:00.000Z", status: "pending", offset: 15, limit: 10,
  });
  const query = calls[2].url.searchParams;
  assert.deepEqual(query.getAll("created_at"), ["gte.2026-12-14T00:00:00.000Z", "lt.2026-12-15T00:00:00.000Z"]);
  assert.equal(query.get("order"), "created_at.desc,id.desc");
  assert.equal(query.get("status"), "eq.pending");
  assert.equal(query.get("offset"), "15");
  assert.equal(query.get("limit"), "10");
  assert.equal(row.actor_email, "staff@example.com");
  for (const key of ["lease", "actor_id", "message"]) assert.ok(!Object.hasOwn(row, key));
  assert.deepEqual(await store.listEvents({ limit: 501 }), []);
  assert.equal(calls[3].url.searchParams.get("limit"), "501");
  await assert.rejects(store.listEvents({ limit: 502 }), { status: 400 });
  await assert.rejects(store.listEvents({ status: "accepted,unknown" }), { status: 400 });
});

test("broadcast reservation reuses the saved payload, completion checks the lease, and finished operations are not claimed", async () => {
  const key = "LINE-123";
  const original = { ...message, altText: "ข้อความก่อนอัปเดต" };
  const accepted = { ...event, status: "accepted", line_request_id: key };
  const { store, calls } = mockStore([
    { claimed: true, lease, event, message: original },
    accepted,
    { claimed: false, event: accepted, message: original },
    new Response(JSON.stringify({ message: "private SQL detail" }), { status: 409 }),
  ]);
  const input = { id, actor: staff, scenario: "warning", message };
  await assert.rejects(store.reserveBroadcast({ ...input, actor }), { status: 400 });
  const reservation = await store.reserveBroadcast(input);
  assert.equal(reservation.claimed, true);
  assert.equal(reservation.lease, lease);
  assert.deepEqual(reservation.message, original);
  assert.deepEqual(JSON.parse(calls[0].options.body), {
    p_id: id, p_actor_id: staff.id, p_actor_email: "staff@example.com", p_scenario: "warning", p_message: message,
  });
  const result = await store.completeBroadcast({ id, lease, status: "accepted", requestId: key });
  assert.equal(result.line_request_id, key);
  assert.deepEqual(JSON.parse(calls[1].options.body), {
    p_id: id, p_lease: lease, p_status: "accepted", p_line_request_id: key, p_error: null,
  });
  assert.deepEqual(await store.reserveBroadcast(input), { claimed: false, event: result });
  await assert.rejects(store.reserveBroadcast(input), { status: 409, message: "Admin operation already exists or is no longer current" });
});

test("broadcast settings consistently control the audited server operation", async () => {
  const { store, calls } = mockStore([
    [{ broadcast_enabled: true }], false, [{ broadcast_enabled: false }],
    Response.json({ code: "PT409" }, { status: 409 }), [],
  ]);
  assert.equal(await store.getBroadcastSetting(), true);
  assert.equal(await store.setBroadcastSetting({ enabled: false, actor: staff }), false);
  assert.equal(await store.getBroadcastSetting(), false);
  assert.equal(calls[1].url.pathname, "/rest/v1/rpc/bimclub_set_broadcast_setting");
  assert.deepEqual(JSON.parse(calls[1].options.body), {
    p_enabled: false, p_actor_id: staff.id, p_actor_email: "staff@example.com",
  });
  await assert.rejects(store.reserveBroadcast({ id, actor: staff, scenario: "warning", message }), {
    status: 409, code: "broadcast_paused",
  });
  await assert.rejects(store.getBroadcastSetting(), { status: 503 });
});
