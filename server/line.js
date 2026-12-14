import { createHash, randomUUID, timingSafeEqual } from "node:crypto";

const ALERT_PATH = "/api/alerts/line";
const LINE_PUSH_URL = "https://api.line.me/v2/bot/message/push";
const LINE_BROADCAST_URL = "https://api.line.me/v2/bot/message/broadcast";
const TARGET_ID = /^[UCR][0-9a-f]{32}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_BODY_BYTES = 32 * 1024;
const MAX_MESSAGE_LENGTH = 5_000;
const MONTHLY_QUOTA_ERROR = "You have reached your monthly limit.";

function sendJson(response, status, payload, headers = {}) {
  response.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    ...headers,
  }).end(JSON.stringify(payload));
}

export function linePreviewId(message, operationId = "") {
  return createHash("sha256").update(operationId).update(JSON.stringify(message)).digest("hex");
}

export function permitsLineDelivery(env) {
  return env.ALERT_DRY_RUN === "false" && (!env.VERCEL_ENV || env.VERCEL_ENV === "production");
}

export function isLineAuthorized(authorization, apiKey) {
  const credential = /^Bearer (\S+)$/i.exec(authorization ?? "")?.[1];
  if (!credential) return false;
  const supplied = Buffer.from(credential);
  return supplied.length === apiKey.length && timingSafeEqual(supplied, apiKey);
}

async function isMonthlyQuotaError(body) {
  if (!body) return false;
  const reader = body.getReader();
  const chunks = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 2_048) return false;
      chunks.push(Buffer.from(value));
    }
    return JSON.parse(Buffer.concat(chunks, size).toString("utf8"))?.message === MONTHLY_QUOTA_ERROR;
  } catch {
    return false;
  } finally {
    reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}

export function createLineSender(env = process.env, {
  requestLine = fetch, timeoutMs = 10_000, dryRun = false, delivery = "push",
} = {}) {
  const token = env.LINE_CHANNEL_ACCESS_TOKEN?.trim();
  const target = env.LINE_TARGET_ID?.trim() ?? "";
  if (delivery !== "push" && delivery !== "broadcast") return null;
  const isBroadcast = delivery === "broadcast";
  if (!dryRun && (!token || (!isBroadcast && !TARGET_ID.test(target)))) return null;
  const endpoint = isBroadcast ? LINE_BROADCAST_URL : LINE_PUSH_URL;

  return async function sendLine(message, retryKey) {
    if (dryRun) return { kind: "dry-run" };
    if (typeof message !== "string" && message?.type !== "flex") throw new TypeError("Expected LINE text or Flex message");
    const lineMessage = typeof message === "string" ? { type: "text", text: message } : message;
    const payload = { messages: [lineMessage] };
    if (!isBroadcast) payload.to = target;
    const signal = AbortSignal.timeout(timeoutMs);
    let result;
    try {
      result = await requestLine(endpoint, {
        method: "POST",
        redirect: "error",
        signal,
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
          "X-Line-Retry-Key": retryKey,
        },
        body: JSON.stringify(payload),
      });
    } catch {
      return { kind: signal.aborted ? "timeout" : "network" };
    }

    const monthlyQuota = result.status === 429 && await isMonthlyQuotaError(result.body);
    if (result.status !== 429) result.body?.cancel().catch(() => {});
    const acceptedRequestId = result.headers.get("X-Line-Accepted-Request-Id");
    const duplicate = result.status === 409 && Boolean(acceptedRequestId);
    const requestId = duplicate ? acceptedRequestId : result.headers.get("X-Line-Request-Id");
    if (result.ok || duplicate) return { kind: "accepted", requestId, duplicate };
    return { kind: "rejected", status: result.status, requestId, monthlyQuota, retryAfter: result.headers.get("Retry-After") };
  };
}

async function readMessage(request) {
  const chunks = [];
  let size = 0;
  for await (const chunk of request.iterator({ destroyOnReturn: false })) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) return { status: 413, error: "Request body is too large" };
    chunks.push(chunk);
  }

  let body;
  try {
    body = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(Buffer.concat(chunks, size)));
  } catch {
    return { status: 400, error: "Request body must be valid UTF-8 JSON" };
  }

  const message = body?.message;
  if (typeof message !== "string" || !message.trim() || message.length > MAX_MESSAGE_LENGTH
    || Object.keys(body).length !== 1) {
    return { status: 400, error: "Send a single message field with 1 to 5000 UTF-16 code units" };
  }
  return { message };
}

export function createLineAlertApi(env = process.env, { requestLine = fetch } = {}) {
  const apiKey = Buffer.from(env.LINE_ALERT_API_KEY?.trim() ?? "");
  const delivery = env.LINE_DELIVERY_MODE?.trim() || "push";
  const sendLine = createLineSender(env, {
    requestLine, dryRun: !permitsLineDelivery(env), delivery,
  });

  return async function lineAlerts(request, response, next) {
    if (request.url?.split("?", 1)[0] !== ALERT_PATH) return next();
    if (request.method !== "POST") {
      return sendJson(response, 405, { error: "Method not allowed" }, { Allow: "POST" });
    }
    if (!sendLine || !apiKey.length) {
      return sendJson(response, 503, { error: "LINE alerts are not configured" });
    }
    if (!isLineAuthorized(request.headers.authorization, apiKey)) {
      return sendJson(response, 401, { error: "Invalid API key" }, { "WWW-Authenticate": "Bearer" });
    }

    if (env.ADMIN_REQUIRE_LOGIN === "true" && delivery === "broadcast" && permitsLineDelivery(env)) {
      return sendJson(response, 403, { error: "Use the authenticated Admin broadcast workflow" });
    }

    const contentType = request.headers["content-type"]?.split(";", 1)[0].trim().toLowerCase();
    if (contentType !== "application/json") {
      return sendJson(response, 415, { error: "Content-Type must be application/json" });
    }

    const retryKey = request.headers["idempotency-key"] ?? randomUUID();
    if (typeof retryKey !== "string" || !UUID.test(retryKey)) {
      return sendJson(response, 400, { error: "Idempotency-Key must be a UUID" });
    }

    try {
      const { message, status, error } = await readMessage(request);
      if (status) {
        return sendJson(response, status, { error }, status === 413 ? { Connection: "close" } : {});
      }

      const headers = { "Idempotency-Key": retryKey };
      const result = await sendLine(message, retryKey);
      if (result.kind === "dry-run") return sendJson(response, 200, { status: "dry-run" }, headers);
      if (result.kind === "timeout") return sendJson(response, 504, { error: "LINE request timed out" }, headers);
      if (result.kind === "network") return sendJson(response, 502, { error: "Could not connect to LINE" }, headers);
      if (result.kind === "accepted") {
        return sendJson(response, 200, { status: "accepted", requestId: result.requestId, duplicate: result.duplicate }, headers);
      }

      if (result.status === 429 && result.retryAfter) headers["Retry-After"] = result.retryAfter;
      return sendJson(response, result.status === 429 ? 429 : 502, {
        error: "LINE did not accept the request",
        lineStatus: result.status,
        requestId: result.requestId,
      }, headers);
    } catch {
      if (!response.destroyed && !response.headersSent) {
        return sendJson(response, 500, { error: "Could not process the LINE alert request" });
      }
    }
  };
}
