const ROLES = ["owner", "operator", "viewer"];
const SCENARIOS = ["live", "warning", "overflow", "daily"];
const COMPLETION_STATUSES = ["accepted", "rejected", "unknown"];
const STATUSES = ["pending", ...COMPLETION_STATUSES, "updated", "removed"];
const UUID = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const EMAIL = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/;
const LOOPBACK = ["localhost", "127.0.0.1", "[::1]"];
// The export asks for one extra row to detect results beyond the 500-row limit.
const EVENT_QUERY_LIMIT = 501;
const EVENT_FIELDS = [
  "id", "created_at", "completed_at", "actor_email", "kind", "scenario", "status",
  "line_request_id", "error", "member_email", "member_role", "member_role_before", "setting_enabled",
];

export function normalizeAdminEmail(value) {
  if (typeof value !== "string") return null;
  const email = value.trim().toLowerCase();
  return email.length <= 254 && EMAIL.test(email) ? email : null;
}

function storeError(status, message) {
  return Object.assign(new Error(message), { status });
}

function restOrigin(value) {
  try {
    const url = new URL(value);
    const protectedTransport = url.protocol === "https:" || (url.protocol === "http:" && LOOPBACK.includes(url.hostname));
    if (protectedTransport && url.pathname === "/" && !url.username && !url.password && !url.search && !url.hash) {
      return new URL("/rest/v1/", url);
    }
  } catch {
    // Missing and invalid configuration both disable the store.
  }
  return null;
}

function eventView(event) {
  if (!event || !UUID.test(event.id) || !STATUSES.includes(event.status)) {
    throw storeError(503, "Invalid response from admin event store");
  }
  const view = Object.fromEntries(EVENT_FIELDS.map((field) => [field, event[field] ?? null]));
  if (typeof event.summary === "string") view.summary = event.summary.slice(0, 400);
  return view;
}

function memberView(member) {
  const email = normalizeAdminEmail(member?.email);
  if (!email || !(member.role === null || ROLES.includes(member.role))) {
    throw storeError(503, "Invalid response from admin member store");
  }
  return { email, role: member.role };
}

function actorFields(actor) {
  const email = normalizeAdminEmail(actor?.email);
  if (!email || !UUID.test(actor.id)) throw storeError(400, "Invalid admin identity");
  return { p_actor_id: actor.id, p_actor_email: email };
}

export function createAdminStore({ env = process.env, request = fetch } = {}) {
  const base = restOrigin(env.SUPABASE_URL);
  const secret = env.SUPABASE_SECRET_KEY?.trim();
  const legacy = env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  const key = secret || legacy;
  const configured = Boolean(base && key && /^[A-Za-z0-9._-]+$/.test(key) && (!secret || secret.startsWith("sb_secret_")));

  async function read(path, { params, body } = {}) {
    if (!configured) throw storeError(503, "Admin database is not configured");
    const url = new URL(path, base);
    if (params) url.search = params.toString();

    const headers = { apikey: key, Accept: "application/json" };
    if (!secret) headers.Authorization = `Bearer ${legacy}`;
    if (body !== undefined) headers["Content-Type"] = "application/json";
    let response;
    try {
      response = await request(url, {
        method: body === undefined ? "GET" : "POST",
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
        redirect: "error",
        cache: "no-store",
        signal: AbortSignal.timeout(3_000),
      });
    } catch {
      throw storeError(503, "Admin database is unavailable");
    }
    if (!response.ok) {
      if (response.status === 409) {
        const result = await response.json().catch(() => null);
        if (result?.code === "PT409") {
          throw Object.assign(storeError(409, "Broadcast is paused"), { code: "broadcast_paused" });
        }
        throw storeError(409, "Admin operation already exists or is no longer current");
      }
      await response.body?.cancel().catch(() => {});
      throw storeError(503, "Admin database is unavailable");
    }
    try {
      return await response.json();
    } catch {
      throw storeError(503, "Invalid response from admin database");
    }
  }

  async function readList(path, params) {
    const result = await read(path, { params });
    if (!Array.isArray(result)) throw storeError(503, "Invalid list from admin database");
    return result;
  }

  return {
    configured,
    async findMember(email) {
      const normalized = normalizeAdminEmail(email);
      if (!normalized) return null;
      const [row] = await readList("bimclub_admin_members", new URLSearchParams({
        select: "email,role", email: `eq.${normalized}`, limit: "1",
      }));
      return row ? memberView(row).role : null;
    },

    async listMembers() {
      const rows = await readList("bimclub_admin_members", new URLSearchParams({
        select: "email,role", order: "email.asc",
      }));
      return rows.map(memberView);
    },

    async setMember({ email, role, actor }) {
      const normalized = normalizeAdminEmail(email);
      if (!normalized || (role !== null && !ROLES.includes(role))) throw storeError(400, "Invalid admin member");
      const row = await read("rpc/bimclub_set_admin_member", {
        body: { p_email: normalized, p_role: role, ...actorFields(actor) },
      });
      return memberView(row);
    },

    async getBroadcastSetting() {
      const [settings] = await readList("bimclub_admin_settings", new URLSearchParams({
        select: "broadcast_enabled", singleton: "eq.true", limit: "1",
      }));
      if (typeof settings?.broadcast_enabled !== "boolean") throw storeError(503, "Broadcast setting is unavailable");
      return settings.broadcast_enabled;
    },

    async setBroadcastSetting({ enabled, actor }) {
      if (typeof enabled !== "boolean") throw storeError(400, "Invalid Broadcast setting");
      const result = await read("rpc/bimclub_set_broadcast_setting", {
        body: { p_enabled: enabled, ...actorFields(actor) },
      });
      if (result !== enabled) throw storeError(503, "Invalid response from admin database");
      return result;
    },

    async listEvents({ from, to, status, limit = 50, offset = 0 } = {}) {
      if (!Number.isSafeInteger(limit) || limit < 1 || limit > EVENT_QUERY_LIMIT || !Number.isSafeInteger(offset) || offset < 0
        || (status && !STATUSES.includes(status)) || (from && !Number.isFinite(Date.parse(from)))
        || (to && !Number.isFinite(Date.parse(to))) || (from && to && Date.parse(from) >= Date.parse(to))) {
        throw storeError(400, "Invalid admin event filters");
      }
      const params = new URLSearchParams({
        select: [...EVENT_FIELDS, "summary:message->>altText"].join(","), order: "created_at.desc,id.desc", limit: String(limit), offset: String(offset),
      });
      if (from) params.append("created_at", `gte.${new Date(from).toISOString()}`);
      if (to) params.append("created_at", `lt.${new Date(to).toISOString()}`);
      if (status) params.set("status", `eq.${status}`);
      return (await readList("bimclub_admin_events", params)).map(eventView);
    },

    async reserveBroadcast({ id, actor, scenario, message }) {
      if (!UUID.test(id) || !SCENARIOS.includes(scenario) || message?.type !== "flex") {
        throw storeError(400, "Invalid LINE broadcast operation");
      }
      const result = await read("rpc/bimclub_reserve_broadcast", {
        body: { p_id: id, ...actorFields(actor), p_scenario: scenario, p_message: message },
      });
      const event = eventView(result?.event);
      if (result.claimed === false) return { claimed: false, event };
      if (result.claimed !== true || !UUID.test(result.lease) || result.message?.type !== "flex") {
        throw storeError(503, "Invalid broadcast reservation from admin database");
      }
      return { claimed: true, event, lease: result.lease, message: result.message };
    },

    async completeBroadcast({ id, lease, status, requestId = null, error = null }) {
      if (!UUID.test(id) || !UUID.test(lease) || !COMPLETION_STATUSES.includes(status)
        || (requestId !== null && (typeof requestId !== "string" || requestId.length > 128))
        || (error !== null && (typeof error !== "string" || error.length > 128))) {
        throw storeError(400, "Invalid LINE broadcast outcome");
      }
      return eventView(await read("rpc/bimclub_complete_broadcast", {
        body: { p_id: id, p_lease: lease, p_status: status, p_line_request_id: requestId, p_error: error },
      }));
    },
  };
}
