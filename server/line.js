import { randomUUID, timingSafeEqual } from "node:crypto";

const ALERT_PATH = "/api/alerts/line";
const LINE_PUSH_URL = "https://api.line.me/v2/bot/message/push";
const TARGET_ID = /^[UCR][0-9a-f]{32}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_BODY_BYTES = 32 * 1024;
const MAX_MESSAGE_LENGTH = 5_000;

function sendJson(response, status, payload, headers = {}) {
  response.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    ...headers,
  }).end(JSON.stringify(payload));
}

function isAuthorized(authorization, apiKey) {
  const credential = /^Bearer (\S+)$/i.exec(authorization ?? "")?.[1];
  if (!credential) return false;
  const supplied = Buffer.from(credential);
  return supplied.length === apiKey.length && timingSafeEqual(supplied, apiKey);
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
  const token = env.LINE_CHANNEL_ACCESS_TOKEN?.trim();
  const target = env.LINE_TARGET_ID?.trim() ?? "";
  const apiKey = Buffer.from(env.LINE_ALERT_API_KEY?.trim() ?? "");

  return async function lineAlerts(request, response, next) {
    if (request.url?.split("?", 1)[0] !== ALERT_PATH) return next();
    if (request.method !== "POST") {
      return sendJson(response, 405, { error: "Method not allowed" }, { Allow: "POST" });
    }
    if (!token || !TARGET_ID.test(target) || !apiKey.length) {
      return sendJson(response, 503, { error: "LINE alerts are not configured" });
    }
    if (!isAuthorized(request.headers.authorization, apiKey)) {
      return sendJson(response, 401, { error: "Invalid API key" }, { "WWW-Authenticate": "Bearer" });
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
      const timeout = AbortSignal.timeout(10_000);
      let result;
      try {
        result = await requestLine(LINE_PUSH_URL, {
          method: "POST",
          redirect: "error",
          signal: timeout,
          headers: {
            "Authorization": `Bearer ${token}`,
            "Content-Type": "application/json",
            "X-Line-Retry-Key": retryKey,
          },
          body: JSON.stringify({ to: target, messages: [{ type: "text", text: message }] }),
        });
      } catch {
        return timeout.aborted
          ? sendJson(response, 504, { error: "LINE request timed out" }, headers)
          : sendJson(response, 502, { error: "Could not connect to LINE" }, headers);
      }

      await result.body?.cancel().catch(() => {});
      const acceptedRequestId = result.headers.get("X-Line-Accepted-Request-Id");
      const duplicate = result.status === 409 && Boolean(acceptedRequestId);
      const requestId = duplicate ? acceptedRequestId : result.headers.get("X-Line-Request-Id");
      if (result.ok || duplicate) {
        return sendJson(response, 200, { status: "accepted", requestId, duplicate }, headers);
      }

      const retryAfter = result.headers.get("Retry-After");
      if (result.status === 429 && retryAfter) headers["Retry-After"] = retryAfter;
      return sendJson(response, result.status === 429 ? 429 : 502, {
        error: "LINE did not accept the request",
        lineStatus: result.status,
        requestId,
      }, headers);
    } catch {
      if (!response.destroyed && !response.headersSent) {
        return sendJson(response, 500, { error: "Could not process the LINE alert request" });
      }
    }
  };
}
