import { randomUUID } from "node:crypto";
import { isIP } from "node:net";
import { buildLineFlex } from "../server/alerts/flex-message.js";
import { createLineSender, isLineAuthorized } from "../server/line.js";
import { createMonitoringApi } from "../server/monitoring-api.js";
import { createMonitoringService } from "../server/monitoring.js";
import { scenarioAt } from "../src/simulation/model.js";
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
      wl: scenario.waterLevel, warn: 0.8, crit: 1, bank: 1, bed: -1.2, measured_at: measuredAt, online: true,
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

function respondToLine(result, payload, response) {
  if (result.kind === "accepted") {
    return send(response, 200, { status: "accepted", requestId: result.requestId, ...payload });
  }
  if (result.kind === "timeout") {
    return send(response, 504, { error: "LINE ตอบช้าเกินกำหนด กรุณาตรวจแชตว่ามีข้อความเข้าหรือไม่" });
  }
  if (result.kind === "rejected" && result.status === 429) {
    const error = result.monthlyQuota ? "LINE แจ้งว่าโควตารายเดือนเต็ม" : "LINE จำกัดความถี่การส่ง กรุณารอก่อนลองอีกครั้ง";
    return send(response, 429, { error });
  }
  if (result.kind === "rejected") {
    return send(response, 502, { error: "LINE ปฏิเสธข้อความทดสอบ กรุณาตรวจ Channel access token และผู้รับที่ตั้งไว้" });
  }
  return send(response, 502, { error: "เชื่อมต่อ LINE เพื่อส่งข้อความทดสอบไม่สำเร็จ" });
}

export function createSimulationTestApi({ env = {}, requestLine, hosted = false } = {}) {
  const dryRunOff = env.ALERT_DRY_RUN === "false";
  const keyName = hosted ? "LINE_TEST_API_KEY" : "LINE_ALERT_API_KEY";
  const apiKey = Buffer.from(env[keyName]?.trim() ?? "");
  const enabled = hosted ? apiKey.length > 0 : dryRunOff;
  const target = env.LINE_TEST_TARGET_ID?.trim() || env.LINE_TARGET_ID;
  const sendLine = enabled ? createLineSender({ ...env, LINE_TARGET_ID: target }, { requestLine, timeoutMs: 4_000 }) : null;
  const broadcastEnabled = !hosted && dryRunOff && env.LINE_TEST_BROADCAST_ENABLED === "true";
  const broadcastLine = broadcastEnabled
    ? createLineSender(env, { requestLine, timeoutMs: 10_000, delivery: "broadcast" })
    : null;
  let sendingTestLine = false;

  async function sendTestScenario(response, { scenario, format, sender, retryKey }) {
    if (sendingTestLine) return send(response, 409, { error: "กำลังส่ง LINE ทดสอบ กรุณารอผลของข้อความที่ส่งอยู่" });
    sendingTestLine = true;
    try {
      const selected = TEST_SCENARIOS.find(({ id }) => id === scenario);
      const [step] = await runSingleScenario(selected);
      const message = simulationMessage(step);
      if (format === "flex") {
        const flexMessage = simulationFlex(step, message, env);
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

  function sendTestBroadcast(request, response, url) {
    if (hosted) return send(response, 404, { error: "Unknown API route" });
    if (!isLocalRequest(request) || !hasSameOrigin(request)) {
      return send(response, 403, { error: "ส่งบรอดแคสต์จากหน้าทดสอบบน localhost เท่านั้น" });
    }
    if (request.method !== "POST") {
      return send(response, 405, { error: "การส่งบรอดแคสต์ต้องใช้ POST" }, { Allow: "POST" });
    }
    const retryKey = request.headers["idempotency-key"];
    if (!hasEmptyBody(request) || !RETRY_KEY.test(retryKey ?? "")) {
      return send(response, 400, { error: "คำขอต้องไม่มี body และมี Idempotency-Key แบบ UUID" });
    }
    const scenario = url.searchParams.get("scenario");
    const format = readFormat(url.searchParams);
    if (format !== "flex" || !FLEX_SCENARIOS.includes(scenario)) {
      return send(response, 400, { error: "เลือกการ์ด Flex จากกรณีเฝ้าระวัง วิกฤต หรือรายงานประจำวัน" });
    }
    if (!broadcastEnabled) {
      return send(response, 503, { error: "ยังไม่ได้เปิด Broadcast ใน Dev Server ให้ตั้ง LINE_TEST_BROADCAST_ENABLED=true และ ALERT_DRY_RUN=false" });
    }
    if (!broadcastLine) {
      return send(response, 503, { error: "ยังไม่ได้ตั้ง LINE_CHANNEL_ACCESS_TOKEN ของบัญชี LINE OA" });
    }
    return sendTestScenario(response, { scenario, format, sender: broadcastLine, retryKey });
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
    if (!format || !FLEX_SCENARIOS.includes(scenario)) {
      return send(response, 400, { error: "เลือก scenario=warning, overflow หรือ daily และเพิ่ม format=flex หากต้องการการ์ด" });
    }
    if (!enabled) return send(response, 503, { error: "ตั้ง ALERT_DRY_RUN=false ใน .env.local แล้วเริ่ม Dev Server ใหม่" });
    if (!sendLine) {
      return send(response, 503, { error: "ตั้ง LINE_CHANNEL_ACCESS_TOKEN และผู้รับ LINE_TEST_TARGET_ID หรือ LINE_TARGET_ID ให้ถูกต้องบนเซิร์ฟเวอร์" });
    }
    return sendTestScenario(response, { scenario, format, sender: sendLine, retryKey: randomUUID() });
  }

  return async function simulationTestApi(request, response, next) {
    if (!request.url?.startsWith(TEST_PATH)) return next();
    const url = new URL(request.url, "http://localhost");
    if (url.pathname === BROADCAST_PATH) return sendTestBroadcast(request, response, url);
    if (url.pathname === SEND_LINE_PATH) return sendTestLine(request, response, url);
    if (url.pathname !== TEST_PATH) return next();
    if (request.method !== "POST") {
      return send(response, 405, { error: "Method not allowed" }, { Allow: "POST" });
    }
    if (request.headers?.["transfer-encoding"] || Number(request.headers?.["content-length"] ?? 0) !== 0) {
      return send(response, 400, { error: "Request body must be empty" });
    }

    const scenario = url.searchParams.get("scenario");
    const selected = TEST_SCENARIOS.find(({ id }) => id === scenario);
    const format = readFormat(url.searchParams);
    if (!format || (!selected && scenario !== "all") || (format === "flex" && !FLEX_SCENARIOS.includes(scenario))) {
      return send(response, 400, { error: "Unknown simulation scenario" });
    }

    try {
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
      if (format === "flex") {
        const [step] = steps;
        const flexMessage = simulationFlex(step, simulationMessage(step), env);
        return send(response, 200, { scenario, steps, flexMessage });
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
