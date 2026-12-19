import { randomUUID } from "node:crypto";
import { isIP } from "node:net";
import { buildLineFlex } from "../server/alerts/flex-message.js";
import { createLineSender, isLineAuthorized, linePreviewId, permitsLineDelivery } from "../server/line.js";
import { createMonitoringApi } from "../server/monitoring-api.js";
import { createMonitoringService } from "../server/monitoring.js";
import { scenarioAt } from "../src/simulation/model.js";
import { CRITICAL_CM, WARNING_CM } from "../src/lib/bangBua.js";
import { BROADCAST_ADMIN_HOST, BROADCAST_ADMIN_ORIGIN, createBroadcastAdmin } from "./broadcast-admin.js";
import { confirmedDebugPreview, debugPreview } from "./debug-preview.js";
import { createMockLine } from "./mock-line.js";
import { TEST_SCENARIOS, TEST_SEQUENCE } from "./scenarios.js";

const TEST_PATH = "/api/simulation-test";
const SEND_LINE_PATH = `${TEST_PATH}/send-line`;
const BROADCAST_PATH = `${TEST_PATH}/broadcast`;
const WATER_PATH = "/api/water-level/latest";
const FIRST_STEP_AT = Date.parse("2026-01-01T01:00:00Z");
const STEP_INTERVAL_MS = 10 * 60_000;
const BANGKOK_OFFSET_MS = 7 * 60 * 60_000;
const LOOPBACK_HOST = /^(localhost|127(?:\.\d{1,3}){3}|\[[0-9a-f:.]+\])(?::([1-9]\d{0,4}))?$/i;
const RETRY_KEY = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const FLEX_SCENARIOS = ["warning", "overflow", "daily"];

async function mockDailyForecast(date) {
  if (date !== "2026-01-01") return null;
  return { date, probabilityPercent: 65, precipitationMm: 4.5 };
}

function mockWaterResponse(scenario, now) {
  if (scenario.waterLevel === null) return new Response(null, { status: 503 });

  const measuredAt = new Date(now + BANGKOK_OFFSET_MS - 60_000).toISOString().slice(0, 19).replace("T", " ");
  return Response.json({
    stations: [{
      id: 22, name: "คลองบางบัว (จำลอง)", river: "คลองบางบัว",
      wl: scenario.waterLevel, warn: WARNING_CM / 100, crit: CRITICAL_CM / 100, bank: CRITICAL_CM / 100,
      bed: -1.2, measured_at: measuredAt, online: true,
    }],
  }, { headers: { "Cache-Control": "public, max-age=60" } });
}

async function callWaterApi(api) {
  const captured = {};
  const response = {
    writeHead(status) {
      captured.status = status;
      return this;
    },
    end(body) {
      captured.water = JSON.parse(body);
    },
  };
  await api({ method: "GET", url: WATER_PATH, headers: {} }, response);
  return captured;
}

function canalStage(water) {
  if (!Number.isFinite(water.waterLevel) || !Number.isFinite(water.bankLevel)) return null;
  return Math.round((water.waterLevel - water.bankLevel) * 100);
}

async function runScenarios(scenarios, getForecast) {
  let scenario;
  let timestamp = FIRST_STEP_AT;
  const now = () => timestamp;
  const monitoring = createMonitoringService({
    env: { DATA_SOURCE_MODE: "popnix", MONITORING_LOG: "off" },
    now,
    request: async () => mockWaterResponse(scenario, now()),
  });
  const waterApi = createMonitoringApi(monitoring, now);
  const line = createMockLine({ now, getForecast });
  const steps = [];

  for (const next of scenarios) {
    scenario = next;
    const { status, water } = await callWaterApi(waterApi);
    const notification = await line.check({ ...water, source: "simulation" }, scenario.lineResponseStatus);
    const stageCm = canalStage(water);
    const canal = stageCm === null ? null : scenarioAt(stageCm);
    steps.push({
      id: scenario.id,
      label: scenario.label,
      apiStatus: status,
      waterLevel: water.waterLevel ?? null,
      warningLevel: water.warningLevel ?? null,
      criticalLevel: water.criticalLevel ?? null,
      bankLevel: water.bankLevel ?? null,
      bedLevel: water.bedLevel ?? null,
      verticalDatum: water.verticalDatum ?? null,
      measuredAt: water.measuredAt ?? null,
      waterStatus: water.waterStatus ?? "unknown",
      dataStatus: water.dataStatus ?? "unavailable",
      stageCm,
      overflowCm: canal ? Math.max(0, canal.deltaCm) : null,
      campusDepthCm: scenario.campusDepthCm,
      flooded: scenario.campusDepthCm === null ? null : scenario.campusDepthCm > 0,
      lineStatus: notification.status,
      lineEvent: notification.event ?? null,
      messages: notification.messages,
    });
    timestamp += STEP_INTERVAL_MS;
  }
  return steps;
}

function runSingleScenario(scenario) {
  const getForecast = scenario.id === "daily" ? mockDailyForecast : undefined;
  return runScenarios([scenario], getForecast);
}

function send(response, status, value, headers) {
  response.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "Vercel-CDN-Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    ...headers,
  }).end(JSON.stringify(value));
}

function isLoopbackAddress(address) {
  if (typeof address !== "string") return false;
  const family = isIP(address);
  if (family === 4) return address.startsWith("127.");
  if (family !== 6 || address.includes("%")) return false;
  const host = new URL(`http://[${address}]`).hostname;
  return host === "[::1]" || /^\[::ffff:7f[0-9a-f]{2}:[0-9a-f]+\]$/.test(host);
}

function isLocalRequest(request) {
  if (!isLoopbackAddress(request.socket?.remoteAddress)) return false;
  const { host } = request.headers ?? {};
  if (typeof host !== "string") return false;

  const parts = LOOPBACK_HOST.exec(host);
  if (!parts || (parts[2] && Number(parts[2]) > 65535)) return false;
  const hostname = parts[1];
  const address = hostname.startsWith("[") ? hostname.slice(1, -1) : hostname;
  return hostname.toLowerCase() === "localhost" || isLoopbackAddress(address);
}

function hasSameOrigin(request) {
  const protocol = request.socket.encrypted ? "https" : "http";
  return request.headers.origin === `${protocol}://${request.headers.host}`;
}

function readFormat(params) {
  if (params.get("scenario") === "debug") {
    return params.size === 3 && params.get("format") === "flex" && params.has("sample") ? "flex" : null;
  }
  if (params.size === 1 && params.has("scenario")) return "text";
  if (params.size === 2 && params.has("scenario") && params.get("format") === "flex") return "flex";
  return null;
}

function hasEmptyBody(request) {
  const length = request.headers["content-length"];
  return request.headers["transfer-encoding"] === undefined && (length === undefined || length === "0");
}

function simulationMessage(step) {
  const [message] = step.messages;
  if (!message) throw new Error("Missing simulated message");
  return `[ทดสอบจำลอง] ${step.label}\nข้อมูลสังเคราะห์สำหรับทดสอบการแจ้งเตือน\n${message}`;
}

function simulationFlex(step, message, env) {
  const thresholdLevel = step.lineEvent === "critical" ? step.criticalLevel : step.warningLevel;
  return buildLineFlex({
    message, kind: step.lineEvent, simulation: true,
    publicBaseUrl: env.LINE_PUBLIC_BASE_URL, simulationImageUrl: env.LINE_TEST_IMAGE_URL,
    simulationStageCm: step.stageCm,
    waterLevel: step.waterLevel, warningLevel: step.warningLevel, criticalLevel: step.criticalLevel,
    verticalDatum: step.verticalDatum,
    alertContext: {
      kind: step.lineEvent, waterLevel: step.waterLevel, verticalDatum: step.verticalDatum,
      measuredAt: Date.parse(step.measuredAt), thresholdLevel, bankLevel: step.bankLevel, bedLevel: step.bedLevel,
    },
  });
}

export async function buildSimulationTestFlex(scenario, env) {
  if (!FLEX_SCENARIOS.includes(scenario)) return null;
  const selected = TEST_SCENARIOS.find(({ id }) => id === scenario);
  const [step] = await runSingleScenario(selected);
  const message = simulationMessage(step);
  return { step, message, flexMessage: simulationFlex(step, message, env) };
}

function respondToLine(result, payload, response) {
  if (result.kind === "accepted") {
    return send(response, 200, { status: "accepted", requestId: result.requestId, ...payload });
  }
  if (result.kind === "timeout") {
    return send(response, 504, { error: "LINE ตอบช้าเกินกำหนด กรุณาตรวจแชตว่ามีข้อความเข้าหรือไม่" });
  }
  if (result.kind === "rejected" && result.status === 429) {
    const error = result.monthlyQuota ? "LINE แจ้งว่าโควตารายเดือนเต็ม" : "LINE จำกัดความถี่การส่ง กรุณารอก่อนลองอีกครั้ง";
    return send(response, 429, { error, retryable: !result.monthlyQuota });
  }
  if (result.kind === "rejected") {
    if (result.status >= 500 || result.status === 408) {
      return send(response, 502, { error: "ยังยืนยันผลกับ LINE ไม่ได้ กรุณาใช้คำขอเดิมเท่านั้น", retryable: true });
    }
    return send(response, 502, { error: `LINE ปฏิเสธข้อความทดสอบ (HTTP ${result.status})`, retryable: false });
  }
  return send(response, 502, { error: "เชื่อมต่อ LINE เพื่อส่งข้อความทดสอบไม่สำเร็จ" });
}

export function createSimulationTestApi({ env = {}, requestLine, hosted = false, now = Date.now } = {}) {
  const dryRunOff = permitsLineDelivery(env);
  const adminOnly = env.ADMIN_REQUIRE_LOGIN === "true";
  const keyName = hosted ? "LINE_TEST_API_KEY" : "LINE_ALERT_API_KEY";
  const apiKey = Buffer.from(env[keyName]?.trim() ?? "");
  const enabled = dryRunOff && (!hosted || apiKey.length > 0);
  const target = env.LINE_TEST_TARGET_ID?.trim() || env.LINE_TARGET_ID;
  const flexEnv = hosted && !env.LINE_PUBLIC_BASE_URL?.trim()
    ? { ...env, LINE_PUBLIC_BASE_URL: BROADCAST_ADMIN_ORIGIN } : env;
  const sendLine = enabled ? createLineSender({ ...env, LINE_TARGET_ID: target }, { requestLine, timeoutMs: 4_000 }) : null;
  const localBroadcastEnabled = !hosted && !adminOnly && dryRunOff && env.LINE_TEST_BROADCAST_ENABLED === "true";
  const canonicalHosted = hosted && (env.VERCEL_ENV === undefined || env.VERCEL_ENV === "production");
  const hostedBroadcastEnabled = canonicalHosted && !adminOnly
    && dryRunOff && env.LINE_TEST_BROADCAST_ENABLED === "true";
  const broadcastAdmin = (localBroadcastEnabled || hostedBroadcastEnabled)
    ? createBroadcastAdmin(env.LINE_CHANNEL_ACCESS_TOKEN?.trim(), now) : null;
  const broadcastLine = broadcastAdmin
    ? createLineSender(env, { requestLine, timeoutMs: 10_000, delivery: "broadcast" })
    : null;
  let sendingTestLine = false;

  async function sendTestScenario(response, { scenario, format, sender, retryKey, headers, sample }) {
    if (sendingTestLine) return send(response, 409, { error: "กำลังส่ง LINE ทดสอบ กรุณารอผลของข้อความที่ส่งอยู่" });
    sendingTestLine = true;
    try {
      if (scenario === "debug") {
        const card = debugPreview(sample, flexEnv, now);
        if (!confirmedDebugPreview(card, flexEnv, headers, now)) {
          return send(response, 409, { error: "ตัวอย่างเปลี่ยนหรือหมดอายุ กรุณาโหลดตัวอย่างใหม่", retryable: false });
        }
        const { message, flexMessage } = card;
        const result = await sender(flexMessage, retryKey);
        return respondToLine(result, { format, message, flexMessage }, response);
      }
      const selected = TEST_SCENARIOS.find(({ id }) => id === scenario);
      const [step] = await runSingleScenario(selected);
      const message = simulationMessage(step);
      if (format === "flex") {
        const flexMessage = simulationFlex(step, message, flexEnv);
        const previewId = headers["x-bimclub-preview"];
        if (previewId !== undefined && linePreviewId(flexMessage) !== previewId) {
          return send(response, 409, { error: "การ์ดมีการเปลี่ยนแปลง กรุณาเปิดตัวอย่างใหม่", retryable: false });
        }
        const result = await sender(flexMessage, retryKey);
        return respondToLine(result, { format, message, flexMessage, step }, response);
      }
      const result = await sender(message, retryKey);
      return respondToLine(result, { message }, response);
    } catch {
      return send(response, 500, { error: "ส่ง LINE ทดสอบไม่สำเร็จ" });
    } finally {
      sendingTestLine = false;
    }
  }

  function sendTestBroadcast(request, response, params) {
    if (request.method !== "POST") {
      return send(response, 405, { error: "การส่งบรอดแคสต์ต้องใช้ POST" }, { Allow: "POST" });
    }
    const retryKey = request.headers["idempotency-key"];
    if (!hasEmptyBody(request) || typeof retryKey !== "string" || !RETRY_KEY.test(retryKey)) {
      return send(response, 400, { error: "คำขอต้องไม่มี body และมี Idempotency-Key แบบ UUID" });
    }
    const scenario = params.get("scenario");
    const format = readFormat(params);
    if (format !== "flex" || (scenario !== "debug" && !FLEX_SCENARIOS.includes(scenario))) {
      return send(response, 400, { error: "เลือกการ์ด Flex จากกรณีเฝ้าระวัง วิกฤต หรือรายงานประจำวัน" });
    }
    if (!broadcastLine) {
      const error = localBroadcastEnabled
        ? "ยังไม่ได้ตั้ง LINE_CHANNEL_ACCESS_TOKEN ของบัญชี LINE OA"
        : "ยังไม่ได้เปิด Broadcast ใน Dev Server ให้ตั้ง LINE_TEST_BROADCAST_ENABLED=true และ ALERT_DRY_RUN=false";
      return send(response, 503, { error });
    }
    return sendTestScenario(response, {
      scenario, format, sender: broadcastLine, retryKey, headers: request.headers, sample: params.get("sample"),
    });
  }

  function isCanonicalHostedRequest(request) {
    return canonicalHosted && request.headers.host === BROADCAST_ADMIN_HOST;
  }

  function handleBroadcastAdmin(request, response) {
    if (adminOnly) {
      return request.method === "GET"
        ? send(response, 200, { authorized: false, adminRequired: true })
        : send(response, 403, { adminRequired: true, error: "เข้าสู่ระบบที่ /admin เพื่อส่ง Broadcast" });
    }
    if (request.method === "GET") {
      const authorized = Boolean(isCanonicalHostedRequest(request) && broadcastAdmin?.isAuthorized(request.headers.cookie));
      return send(response, 200, { authorized });
    }
    if (request.method !== "POST") {
      return send(response, 405, { error: "Method not allowed" }, { Allow: "GET, POST" });
    }
    if (!isCanonicalHostedRequest(request) || request.headers.origin !== BROADCAST_ADMIN_ORIGIN) {
      return send(response, 403, { error: "เปิดลิงก์ผู้ดูแลบนเว็บ BimClub เพื่อส่งบรอดแคสต์" });
    }
    if (!hasEmptyBody(request)) return send(response, 400, { error: "Request body must be empty" });
    if (!hostedBroadcastEnabled) return send(response, 503, { error: "ตั้ง LINE_TEST_BROADCAST_ENABLED=true และ ALERT_DRY_RUN=false ใน Vercel Production แล้ว redeploy" });
    if (!broadcastAdmin) return send(response, 503, { error: "ยังไม่ได้ตั้ง LINE_CHANNEL_ACCESS_TOKEN บนเว็บ" });
    const cookie = broadcastAdmin.sessionCookie(request.headers["x-bimclub-admin-link"]);
    if (!cookie) return send(response, 401, { error: "ลิงก์ผู้ดูแลใช้ไม่ได้หรือหมดอายุแล้ว ตรวจว่า LINE_CHANNEL_ACCESS_TOKEN ในเครื่องและ Vercel Production เป็นค่าเดียวกัน" });
    return send(response, 200, { authorized: true }, { "Set-Cookie": cookie });
  }

  function handleBroadcastLink(request, response) {
    if (hosted) return send(response, 404, { error: "Unknown API route" });
    if (!isLocalRequest(request) || !hasSameOrigin(request)) {
      return send(response, 403, { error: "เปิดลิงก์ผู้ดูแลจากหน้าจำลองในเครื่องเท่านั้น" });
    }
    if (request.method !== "POST") {
      return send(response, 405, { error: "Method not allowed" }, { Allow: "POST" });
    }
    if (!hasEmptyBody(request)) return send(response, 400, { error: "Request body must be empty" });
    if (!broadcastAdmin) return send(response, 503, { error: "ยังไม่ได้เปิดการส่ง Broadcast ในเครื่อง" });
    return send(response, 200, { url: broadcastAdmin.privateLink() });
  }

  async function sendTestLine(request, response, url) {
    if (!hosted && (!isLocalRequest(request) || (request.headers.origin !== undefined && !hasSameOrigin(request)))) {
      return send(response, 403, { error: "ส่ง LINE ทดสอบจาก localhost บนเครื่องที่รัน Dev Server" });
    }
    if (request.method !== "POST") {
      return send(response, 405, { error: "การส่ง LINE ทดสอบต้องใช้ POST" }, { Allow: "POST" });
    }
    if (hosted || request.headers.origin === undefined) {
      if (!apiKey.length) {
        if (hosted) return send(response, 503, { error: "ยังไม่ได้เปิดการส่งทดสอบบนเว็บ กรุณาตั้ง LINE_TEST_API_KEY บนเซิร์ฟเวอร์" });
        return send(response, 403, { error: "ตั้ง LINE_ALERT_API_KEY เพื่อส่งผ่าน Postman" });
      }
      if (!isLineAuthorized(request.headers.authorization, apiKey)) {
        return send(response, 401, { error: `กรอกคีย์ ${keyName} ที่ถูกต้อง` }, { "WWW-Authenticate": "Bearer" });
      }
    }
    if (!hasEmptyBody(request)) {
      return send(response, 400, { error: "คำขอส่ง LINE ทดสอบต้องไม่มีข้อมูลใน body" });
    }

    const scenario = url.searchParams.get("scenario");
    const format = readFormat(url.searchParams);
    if (scenario === "debug" && (hosted || adminOnly || !hasSameOrigin(request))) {
      return send(response, 403, { error: "การ์ด Debug สำหรับแชตเดียวส่งได้จากเครื่องทดสอบเท่านั้น" });
    }
    if (!format || (scenario !== "debug" && !FLEX_SCENARIOS.includes(scenario))) {
      return send(response, 400, { error: "เลือก scenario=warning, overflow หรือ daily และเพิ่ม format=flex หากต้องการการ์ด" });
    }
    if (env.VERCEL_ENV && env.VERCEL_ENV !== "production") return send(response, 403, { error: "ปิดการส่ง LINE บน Vercel Preview" });
    if (!enabled) return send(response, 503, { error: hosted
      ? "ตั้ง ALERT_DRY_RUN=false ใน Vercel Production แล้ว redeploy"
      : "ตั้ง ALERT_DRY_RUN=false ใน .env.local แล้วเริ่ม Dev Server ใหม่" });
    if (!sendLine) {
      return send(response, 503, { error: "ตั้ง LINE_CHANNEL_ACCESS_TOKEN และผู้รับ LINE_TEST_TARGET_ID หรือ LINE_TARGET_ID ให้ถูกต้องบนเซิร์ฟเวอร์" });
    }
    const retryKey = request.headers["idempotency-key"] ?? (scenario === "debug" ? null : randomUUID());
    if (typeof retryKey !== "string" || !RETRY_KEY.test(retryKey)) {
      return send(response, 400, { error: "Idempotency-Key must be a UUID" });
    }
    return sendTestScenario(response, { scenario, format, sender: sendLine, retryKey,
      headers: request.headers, sample: url.searchParams.get("sample") });
  }

  return async function simulationTestApi(request, response, next) {
    if (!request.url?.startsWith(TEST_PATH)) return next();
    const url = new URL(request.url, "http://localhost");
    if (url.pathname === BROADCAST_PATH) {
      if (adminOnly) return send(response, 403, { error: "เข้าสู่ระบบที่ /admin เพื่อส่ง Broadcast" });
      if (hosted) return send(response, 404, { error: "Unknown API route" });
      if (!isLocalRequest(request) || !hasSameOrigin(request)) {
        return send(response, 403, { error: "ส่งบรอดแคสต์จากหน้าทดสอบบน localhost เท่านั้น" });
      }
      return sendTestBroadcast(request, response, url.searchParams);
    }
    if (url.pathname === SEND_LINE_PATH) return sendTestLine(request, response, url);
    if (url.pathname !== TEST_PATH) return next();
    const action = url.searchParams.get("action");
    if (action === "broadcast") {
      if (adminOnly) {
        return send(response, 403, { error: "เข้าสู่ระบบที่ /admin เพื่อส่ง Broadcast" });
      }
      if (!isCanonicalHostedRequest(request) || request.headers.origin !== BROADCAST_ADMIN_ORIGIN
        || !broadcastAdmin?.isAuthorized(request.headers.cookie)) {
        return send(response, 403, { error: "เปิดลิงก์ผู้ดูแลบนเว็บ BimClub เพื่อส่งบรอดแคสต์" });
      }
      if (url.searchParams.getAll("action").length !== 1) return send(response, 400, { error: "Invalid action" });
      url.searchParams.delete("action");
      return sendTestBroadcast(request, response, url.searchParams);
    }
    if (action === "broadcast-admin" && url.searchParams.size === 1) return handleBroadcastAdmin(request, response);
    if (action === "broadcast-link" && url.searchParams.size === 1) return handleBroadcastLink(request, response);
    if (request.method !== "POST") {
      return send(response, 405, { error: "Method not allowed" }, { Allow: "POST" });
    }
    if (request.headers?.["transfer-encoding"] || Number(request.headers?.["content-length"] ?? 0) !== 0) {
      return send(response, 400, { error: "Request body must be empty" });
    }

    const scenario = url.searchParams.get("scenario");
    const selected = TEST_SCENARIOS.find(({ id }) => id === scenario);
    const format = readFormat(url.searchParams);
    if (scenario === "debug" && format === "flex") {
      // A demonstration password grants no LINE privileges. For local development
      // and legacy deployments apply the same checks as their send endpoints.
      const authorized = hosted
        ? isCanonicalHostedRequest(request) && request.headers.origin === BROADCAST_ADMIN_ORIGIN
          && broadcastAdmin?.isAuthorized(request.headers.cookie)
        : isLocalRequest(request) && hasSameOrigin(request);
      if (adminOnly || !authorized) return send(response, 403, { error: "ไม่มีสิทธิ์เตรียมส่งการ์ด Debug" });
      const card = debugPreview(url.searchParams.get("sample"), flexEnv, now);
      if (!card) return send(response, 400, { error: "ข้อมูลทดสอบไม่ถูกต้อง" });
      return send(response, 200, { ...card, deliveryConfigured: Boolean(broadcastLine), pushConfigured: !hosted && Boolean(sendLine) });
    }
    if (!format || (!selected && scenario !== "all") || (format === "flex" && !FLEX_SCENARIOS.includes(scenario))) {
      return send(response, 400, { error: "Unknown simulation scenario" });
    }

    try {
      if (format === "flex") {
        const { step, flexMessage } = await buildSimulationTestFlex(scenario, flexEnv);
        return send(response, 200, { scenario, steps: [step], flexMessage, previewId: linePreviewId(flexMessage) });
      }
      let steps;
      if (scenario === "all") {
        steps = await runScenarios(TEST_SEQUENCE);
      } else if (scenario === "recovery") {
        // A recovery alert is possible after the engine observes a warning.
        const warning = TEST_SCENARIOS.find(({ id }) => id === "warning");
        const [, recovery] = await runScenarios([warning, selected]);
        steps = [recovery];
      } else {
        steps = await runSingleScenario(selected);
      }
      return send(response, 200, { scenario, steps });
    } catch {
      return send(response, 500, { error: "Simulation test failed" });
    }
  };
}

let hostedApi;
export function handleHostedSimulationTest(request, response) {
  hostedApi ??= createSimulationTestApi({ env: process.env, hosted: true });
  return hostedApi(request, response, () => send(response, 404, { error: "Unknown API route" }));
}
