import { isLineAuthorized } from "../line.js";
import { createAlertService } from "./service.js";

const PATH = "/api/alerts/check";

function send(response, status, payload, headers = {}) {
  response.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "Vercel-CDN-Cache-Control": "no-store",
    ...headers,
  }).end(JSON.stringify(payload));
}

export function createAlertCheckApi(env = process.env, { persistentHost = true, ...options } = {}) {
  const key = Buffer.from(env.LINE_ALERT_API_KEY?.trim() ?? "");
  const runner = env.ALERT_RUNNER ?? "http";
  const service = (persistentHost || options.store) && runner === "http"
    ? createAlertService({ ...options, env }) : null;

  return async function alertCheck(request, response, next) {
    if (request.url?.split("?", 1)[0] !== PATH) return next();
    if (request.method !== "POST") return send(response, 405, { error: "Method not allowed" }, { Allow: "POST" });
    if (!key.length) return send(response, 503, { error: "Automatic alert checks are not configured" });
    if (!isLineAuthorized(request.headers.authorization, key)) {
      return send(response, 401, { error: "Invalid API key" }, { "WWW-Authenticate": "Bearer" });
    }
    if (!service) return send(response, 503, { error: "Automatic alert checks are not configured" });
    if (request.headers["transfer-encoding"] || Number(request.headers["content-length"] ?? 0) !== 0) {
      return send(response, 400, { error: "Alert checks do not accept a request body" });
    }

    try {
      return send(response, 200, await service.check());
    } catch {
      console.error(JSON.stringify({ event: "line-alert", status: "error", reason: "state-unavailable" }));
      return send(response, 503, { error: "Automatic alert check could not complete" });
    }
  };
}
