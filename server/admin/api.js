import { simulationAlerts } from "./simulation-alerts.js";
import { createSimulationStore } from "./simulation-store.js";
import { isDeepStrictEqual } from "node:util";
import { confirmedDebugPreview, debugPreview } from "../../simulation-test/debug-preview.js";
import { buildAdminPreview } from "./preview.js";
import { createLineSender, permitsLineDelivery } from "../line.js";
import { getMonitoringService } from "../monitoring.js";
import { createPresenterAccess } from "../simulation-auth.js";
import { HISTORY_HOURS } from "../providers/popnix.js";
import { createAdminAccess } from "./access.js";
import { normalizeAdminEmail } from "./store.js";

export const ADMIN_PATH = "/api/admin";
const PAGE_SIZE = 50;
const EXPORT_SIZE = 500;
const BANGKOK_DAY_MS = 86_400_000;
const RETRY_KEY = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ROLES = ["owner", "operator", "viewer"];
const EVENT_STATES = ["pending", "accepted", "rejected", "unknown", "updated", "removed"];
const EVENT_FIELDS = [
  "id", "created_at", "completed_at", "kind", "actor_email", "scenario", "summary", "status", "line_request_id", "error",
  "member_email", "member_role_before", "member_role", "setting_enabled",
];
const METHODS = {
  session: "GET", login: "POST", callback: "GET", logout: "POST",
  events: "GET", measurements: "GET", members: "GET, POST", preview: "GET", settings: "GET, POST", "simulation-alerts": "GET, POST", broadcast: "POST",
};
const privateHeaders = {
  "Cache-Control": "private, no-store",
  "Vercel-CDN-Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
};
const bangkokTime = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Asia/Bangkok", dateStyle: "short", timeStyle: "medium",
});

function json(response, status, body, headers) {
  return response.writeHead(status, {
    ...privateHeaders,
    "Content-Type": "application/json; charset=utf-8",
    ...headers,
  }).end(JSON.stringify(body));
}

function error(response, status, message) {
  return json(response, status, { error: message });
}

function csvCell(value) {
  if (value === null || value === undefined) return "";
  if (typeof value === "number") return String(value);
  const content = String(value);
  const safe = /^(?:[\s\uFEFF]*[=+@-]|[\r\n\t])/.test(content) ? "'" + content : content;
  return '"' + safe.replaceAll('"', '""') + '"';
}

function csv(response, filename, fields, rows) {
  const body = [fields, ...rows].map((row) => row.map(csvCell).join(",")).join("\r\n");
  return response.writeHead(200, {
    ...privateHeaders,
    "Content-Type": "text/csv; charset=utf-8",
    "Content-Disposition": `attachment; filename="${filename}"`,
  }).end("\uFEFF" + body + "\r\n");
}

function fitsQuery(params, names) {
  return [...params.keys()].every((key) => names.includes(key) && params.getAll(key).length === 1);
}

function startOfThaiDay(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = Date.parse(value + "T00:00:00.000Z");
  if (!Number.isFinite(date) || new Date(date).toISOString().slice(0, 10) !== value) return null;
  return date - 7 * 60 * 60 * 1000;
}

async function readObject(request) {
  if (request.headers["content-type"]?.split(";")[0].trim().toLowerCase() !== "application/json") return null;
  const chunks = [];
  let bytes = 0;
  for await (const chunk of request.iterator({ destroyOnReturn: false })) {
    bytes += chunk.length;
    if (bytes > 4096) return null;
    chunks.push(chunk);
  }
  try {
    const payload = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(Buffer.concat(chunks)));
    return payload && typeof payload === "object" && !Array.isArray(payload) ? payload : null;
  } catch {
    return null;
  }
}

function lineOutcome(result) {
  if (result.kind === "accepted") return { status: "accepted", responseStatus: 200, requestId: result.requestId };
  if (result.status === 429) {
    const error = result.monthlyQuota ? "โควตาข้อความ LINE รายเดือนเต็ม" : "LINE จำกัดความถี่การส่ง กรุณารอแล้วตรวจข้อมูลใหม่";
    return { status: "rejected", responseStatus: 429, requestId: result.requestId, error };
  }
  if (result.kind === "rejected" && result.status >= 400 && result.status < 500 && result.status !== 408) {
    return { status: "rejected", responseStatus: 502, requestId: result.requestId, error: `LINE ปฏิเสธคำขอ (HTTP ${result.status})` };
  }
  return {
    status: "unknown",
    responseStatus: result.kind === "timeout" ? 504 : 502,
    requestId: result.requestId,
    error: "ยังยืนยันผล LINE ไม่ได้ กรุณาลองคำขอเดิมจากกล่องยืนยันเพื่อป้องกันการส่งซ้ำ",
  };
}

export function createAdminApi({
  env = process.env, request, requestLine, now = Date.now, getHistory, getWater,
  store: customStore, auth: customAuth, localSimulation = false, simulationStore = createSimulationStore(env),
} = {}) {
  const { configured, auth, store, ownerEmail } = createAdminAccess({
    env, request, now, store: customStore, auth: customAuth,
  });
  const testEnabled = env.LINE_TEST_BROADCAST_ENABLED === "true";
  const liveEnabled = env.LINE_LIVE_BROADCAST_ENABLED === "true";
  // Standalone username sessions can use just the LINE actions. Never fall back
  // to them when the deployment requires Google, even during a Supabase outage.
  const standalone = env.ADMIN_REQUIRE_LOGIN !== "true" && env.SIMULATION_LINE_ENABLED === "true";
  const lineAccess = standalone ? createPresenterAccess({ env, now, localSimulation }) : null;
  const sender = (configured || standalone) && permitsLineDelivery(env) && (testEnabled || liveEnabled)
    ? createLineSender(env, { requestLine, timeoutMs: 5_000, delivery: "broadcast" }) : null;
  const site = standalone && env.SIMULATION_ORIGIN?.trim();
  const flexEnv = { ...env, LINE_PUBLIC_BASE_URL: env.LINE_PUBLIC_BASE_URL?.trim()
    || (site && site.startsWith("https://") ? site : auth.origin) };

  const readWater = getWater ?? (() => getMonitoringService().getWater());
  const previewFor = (scenario, params) => scenario === "debug"
    ? debugPreview(params.get("sample"), flexEnv, now)
    : buildAdminPreview(scenario, flexEnv, readWater, now);

  function unavailableCard(response, scenario) {
    return json(response, scenario === "live" ? 409 : 400, {
      error: scenario === "live"
        ? "ยังไม่มีข้อมูลคลองบางบัวที่สดและมีเกณฑ์ครบ กรุณาตรวจสถานีแล้วโหลดค่าใหม่"
        : "กรุณาเลือกการ์ดจากตัวอย่าง",
      retryable: false,
    });
  }

  async function preview(params, response) {
    const scenario = params.get("scenario");
    if (!fitsQuery(params, scenario === "debug" ? ["scenario", "sample"] : ["scenario"])) {
      return error(response, 400, "กรุณาเลือกประเภทการ์ด");
    }
    const card = await previewFor(scenario, params);
    if (!card) return unavailableCard(response, scenario);
    return json(response, 200, {
      ...card, deliveryConfigured: Boolean(sender && (scenario === "live" ? liveEnabled : testEnabled)),
    });
  }

  async function listEvents(params, response) {
    if (!fitsQuery(params, ["from", "to", "status", "page", "format"])) {
      return error(response, 400, "ตัวกรองประวัติไม่ถูกต้อง");
    }
    const from = params.has("from") ? startOfThaiDay(params.get("from")) : undefined;
    const to = params.has("to") ? startOfThaiDay(params.get("to")) : undefined;
    const status = params.get("status");
    const page = params.get("page") ?? "1";
    const format = params.get("format") ?? "json";
    if (from === null || to === null || (from !== undefined && to !== undefined && from > to)
      || (status && !EVENT_STATES.includes(status)) || !/^[1-9]\d{0,4}$/.test(page)
      || !["json", "print", "csv"].includes(format)) {
      return error(response, 400, "ช่วงวันที่หรือสถานะไม่ถูกต้อง");
    }
    const limit = format === "json" ? PAGE_SIZE : EXPORT_SIZE;
    const events = await store.listEvents({
      from: from === undefined ? undefined : new Date(from).toISOString(),
      to: to === undefined ? undefined : new Date(to + BANGKOK_DAY_MS).toISOString(),
      status: status || undefined, limit: limit + 1,
      offset: format === "json" ? (Number(page) - 1) * PAGE_SIZE : 0,
    });
    const visible = events.slice(0, limit);
    const hasMore = events.length > limit;
    if (format === "csv") {
      if (hasMore) return error(response, 422, "พบข้อมูลเกิน 500 รายการ กรุณาเลือกช่วงวันที่สั้นลงก่อนส่งออก");
      return csv(response, "bimclub-activity.csv", [...EVENT_FIELDS, "created_at_bangkok"], visible.map((row) => [
        ...EVENT_FIELDS.map((key) => row[key]), bangkokTime.format(new Date(row.created_at)),
      ]));
    }
    return json(response, 200, { events: visible, hasMore });
  }

  async function measurements(params, response) {
    const hours = params.get("hours") ?? "24";
    const format = params.get("format") ?? "json";
    if (!fitsQuery(params, ["hours", "format"]) || !HISTORY_HOURS.includes(hours) || !["json", "csv"].includes(format)) {
      return error(response, 400, "กรุณาเลือกช่วงข้อมูลย้อนหลังที่รองรับ");
    }
    const { value } = await (getHistory ?? getMonitoringService().getHistoryResult)(hours);
    if (!value || value.dataStatus === "unavailable") return error(response, 503, "ข้อมูลย้อนหลังไม่พร้อมใช้งาน");
    if (format === "csv") {
      return csv(response, `bimclub-water-${hours}h.csv`,
        ["measured_at", "measured_at_bangkok", "station_id", "water_level", "min", "max", "unit", "vertical_datum", "source", "data_status"],
        value.points.map((point) => [
          point.measuredAt, bangkokTime.format(new Date(point.measuredAt)), value.stationId, point.waterLevel, point.min, point.max,
          value.unit, value.verticalDatum, value.source, value.dataStatus,
        ]));
    }
    return json(response, 200, value);
  }

  async function members(request, response, user) {
    if (user.role !== "owner") return error(response, 403, "เฉพาะเจ้าของระบบที่จัดการผู้ใช้ได้");
    if (request.method === "GET") {
      const members = (await store.listMembers()).filter(({ email }) => email !== ownerEmail);
      return json(response, 200, { members: [{ email: ownerEmail, role: "owner", protected: true }, ...members] });
    }
    const payload = await readObject(request);
    const email = normalizeAdminEmail(payload?.email);
    if (!email || Object.keys(payload).length !== 2 || (payload.role !== null && !ROLES.includes(payload.role))) {
      return error(response, 400, "อีเมลหรือสิทธิ์ที่ระบุไม่ถูกต้อง");
    }
    if (email === ownerEmail || email === user.email) {
      return error(response, 403, "ไม่สามารถแก้สิทธิ์ของตนเองหรือเจ้าของระบบหลักที่นี่ได้");
    }
    const row = await store.setMember({ email, role: payload.role, actor: user });
    return json(response, 200, { member: row });
  }

  async function settings(request, response, user) {
    if (user.role !== "owner") return error(response, 403, "เฉพาะเจ้าของระบบที่จัดการ LINE ได้");
    if (request.method === "GET") {
      return json(response, 200, { broadcastEnabled: await store.getBroadcastSetting(), liveAvailable: Boolean(sender) });
    }
    const payload = await readObject(request);
    if (!payload || Object.keys(payload).length !== 1 || typeof payload.broadcastEnabled !== "boolean") {
      return error(response, 400, "การตั้งค่า Broadcast ไม่ถูกต้อง");
    }
    const broadcastEnabled = await store.setBroadcastSetting({ enabled: payload.broadcastEnabled, actor: user });
    return json(response, 200, { broadcastEnabled, liveAvailable: Boolean(sender) });
  }

  async function deliver(message, id) {
    try {
      return lineOutcome(await sender(message, id));
    } catch {
      return lineOutcome({ kind: "network" });
    }
  }

  function receipt(response, outcome, history = {}) {
    if (outcome.status !== "accepted") {
      return json(response, outcome.responseStatus, { error: outcome.error, retryable: outcome.status === "unknown", ...history });
    }
    return json(response, 200, { status: "accepted", requestId: outcome.requestId, ...history });
  }

  async function broadcast(request, response, params, user, startedAt) {
    if (!sender) return error(response, 503, "ระบบยังไม่ได้เปิดการส่ง LINE จริง");
    const id = request.headers["idempotency-key"];
    const scenario = params.get("scenario");
    const fields = scenario === "debug" ? ["format", "scenario", "sample"] : ["format", "scenario"];
    const nonempty = request.headers["transfer-encoding"] !== undefined || Number(request.headers["content-length"] ?? 0) !== 0;
    if (typeof id !== "string" || !RETRY_KEY.test(id) || nonempty
      || !fitsQuery(params, fields) || params.get("format") !== "flex") {
      return error(response, 400, "คำขอส่งการ์ดไม่ถูกต้อง");
    }
    if (!(scenario === "live" ? liveEnabled : testEnabled)) {
      return json(response, 403, { error: "ยังไม่ได้เปิดส่งการ์ดประเภทนี้", retryable: false });
    }
    const payload = await previewFor(scenario, params);
    if (!payload) return unavailableCard(response, scenario);
    if (request.headers["x-bimclub-preview"] !== payload.previewId || (payload.operationId && id !== payload.operationId)
      || (scenario === "debug" && !confirmedDebugPreview(payload, env, request.headers, now))
      || (payload.expires && now() >= payload.expires)) {
      return json(response, 409, { error: "ข้อมูลเปลี่ยนแล้ว กรุณาโหลดตัวอย่างใหม่ก่อนยืนยัน", retryable: false });
    }
    // Leave time for the LINE call and the completion write within the 20-second Function.
    if (now() - startedAt > 6_000) return error(response, 503, "โหลดข้อมูลช้าเกินไป ยังไม่ได้ส่ง กรุณาลองใหม่");
    // No Supabase audit store in standalone mode. Keep LINE's retry key and
    // the same server-rendered, freshly rechecked Flex as the preview.
    if (standalone) return receipt(response, await deliver(payload.flexMessage, id));
    const reservation = await store.reserveBroadcast({ id, actor: user, scenario: payload.logScenario ?? scenario, message: payload.flexMessage });
    if (!reservation.claimed) {
      if (reservation.event.status === "accepted") {
        return json(response, 200, { status: "accepted", requestId: reservation.event.line_request_id });
      }
      return json(response, 409, {
        error: reservation.event.error || "คำขอนี้กำลังประมวลผลหรือสิ้นสุดแล้ว กรุณาตรวจประวัติการส่ง",
        retryable: reservation.event.status !== "rejected",
      });
    }

    if (!isDeepStrictEqual(reservation.message, payload.flexMessage) || (payload.expires && now() >= payload.expires)) {
      const reason = "ตัวอย่างเปลี่ยนหรือหมดอายุ ยังไม่ได้ส่ง กรุณาตรวจประวัติและโหลดข้อมูลใหม่";
      await store.completeBroadcast({ id, lease: reservation.lease, status: "unknown", error: reason });
      return json(response, 409, { error: reason, retryable: false });
    }

    const outcome = await deliver(reservation.message, id);
    // Retry only the audit write, never the LINE call. Leave headroom for the Function deadline.
    let saved = false;
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        await store.completeBroadcast({ id, lease: reservation.lease, ...outcome });
        saved = true;
        break;
      } catch (failure) {
        if (failure.status !== 503 || now() - startedAt >= 16_000) break;
      }
    }
    return receipt(response, outcome, saved ? {} : { historyPending: true });
  }

  return async function adminApi(request, response, url = new URL(request.url, "http://localhost")) {
    const startedAt = now();
    const params = new URLSearchParams(url.search);
    const actions = params.getAll("action");
    const [action] = actions;
    if (actions.length !== 1 || !Object.hasOwn(METHODS, action)) return error(response, 404, "ไม่พบเส้นทางผู้ดูแล");
    const allow = METHODS[action];
    if (!allow.split(", ").includes(request.method)) return json(response, 405, { error: "Method not allowed" }, { Allow: allow });
    const lineAction = action === "simulation-alerts" || action === "preview" || action === "broadcast";
    if (action === "session" && lineAccess?.(request).configured) {
      return json(response, 200, { googleEnabled: false, user: null, broadcastEnabled: false });
    }
    const scoped = lineAction && lineAccess?.(request);
    if (!configured && !scoped) return error(response, 503, "ระบบผู้ดูแลยังไม่ได้ตั้งค่า");
    if (request.method === "POST" && !(scoped ? scoped.sameOrigin : auth.sameOrigin(request))) {
      return error(response, 403, "เปิดหน้าจัดการจากเว็บ BimClub เพื่อดำเนินการ");
    }
    params.delete("action");
    try {
      if (action === "login") return await auth.login(request, response);
      if (action === "callback") return await auth.callback(request, response, url);
      if (action === "logout") return await auth.logout(request, response);
      const user = configured ? await auth.authenticate(request, response) : null;
      if (action === "session") {
        const canSend = Boolean(user && ["owner", "operator"].includes(user.role) && sender);
        return json(response, 200, {
          user: user ? { email: user.email, role: user.role } : null,
          broadcastEnabled: canSend && await store.getBroadcastSetting(),
        });
      }
      if (!user && !scoped?.authenticated) return error(response, 401, "กรุณาเข้าสู่ระบบผู้ดูแล");
      if (lineAction) {
        if (!(scoped ? scoped.canSendLine : ["owner", "operator"].includes(user.role))) {
          return error(response, 403, "บัญชีนี้ไม่มีสิทธิ์ส่ง Broadcast");
        }
        if (action === "simulation-alerts") {
          if (params.size) return error(response, 400, "ไม่รองรับพารามิเตอร์นี้");
          const readOnly = request.method === "GET";
          const [status, result] = await simulationAlerts({
            store: simulationStore, now, baseUrl: flexEnv.LINE_PUBLIC_BASE_URL, readOnly,
            body: readOnly ? null : await readObject(request),
            available: Boolean(sender && testEnabled && (standalone || await store.getBroadcastSetting())),
            send: async (card, id) => {
              if (standalone) return deliver(card.flexMessage, id);
              const reservation = await store.reserveBroadcast({ id, actor: user, scenario: card.logScenario, message: card.flexMessage });
              if (!reservation.claimed || !isDeepStrictEqual(reservation.message, card.flexMessage)) {
                return { status: "unknown", error: "ตรวจประวัติก่อนส่งอีกครั้ง" };
              }
              const outcome = await deliver(card.flexMessage, id);
              await store.completeBroadcast({ id, lease: reservation.lease, ...outcome });
              return outcome;
            },
          });
          return json(response, status, result);
        }
        if (action === "preview") return await preview(params, response);
        return await broadcast(request, response, params, user, startedAt);
      }
      if (action === "events") return await listEvents(params, response);
      if (action === "measurements") return await measurements(params, response);
      if (action === "members") return await members(request, response, user);
      if (action === "settings") return await settings(request, response, user);
      return error(response, 404, "ไม่พบเส้นทางผู้ดูแล");
    } catch (failure) {
      if (!response.headersSent) {
        if (failure.code === "broadcast_paused") {
          return json(response, 409, { error: "เจ้าของระบบพักการส่ง Broadcast ไว้", retryable: false });
        }
        if (failure.status === 409) return json(response, 409, {
          error: "มีคำขอเดิมหรือสิทธิ์เปลี่ยนไป กรุณาตรวจประวัติก่อนส่ง", retryable: false,
        });
        return error(response, 503, "ระบบผู้ดูแลยังดำเนินการไม่ได้ กรุณาลองใหม่อีกครั้ง");
      }
    }
  };
}
