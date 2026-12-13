import { findPopnixEndpoint, POPNIX_API, POPNIX_RELAY_PATH } from "../src/data-sources.js";
import { createPopnixClient, HISTORY_HOURS } from "./providers/popnix.js";

const WINDOW_VALUES = ["30", "60", "180", "360", "1440"];
const STATION_ID = /^[1-9]\d{0,8}$/;

function buildUpstreamUrl(endpoint, query) {
  const url = new URL(endpoint.url);
  if (endpoint === POPNIX_API.overview) {
    const minutes = query.get("w") ?? "60";
    if (!WINDOW_VALUES.includes(minutes) || query.size !== query.getAll("w").length || query.size > 1) return null;
    url.searchParams.set("w", minutes);
    return url;
  }
  if (endpoint === POPNIX_API.history) {
    const id = query.get("id");
    const hours = query.get("h") ?? "24";
    if (!STATION_ID.test(id ?? "") || !HISTORY_HOURS.includes(hours) || query.getAll("id").length !== 1
      || query.getAll("h").length > 1 || query.size !== 1 + query.getAll("h").length) return null;
    url.searchParams.set("id", id);
    url.searchParams.set("h", hours);
    return url;
  }
  return query.size === 0 ? url : null;
}

function sendError(response, status, message, headers) {
  response.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    ...headers,
  }).end(JSON.stringify({ error: message }));
}

export function createPopnixRelay({ request, now = Date.now, client = createPopnixClient({ request, now }) } = {}) {
  return async function relay(incoming, outgoing, next) {
    if (!incoming.url?.startsWith(`${POPNIX_RELAY_PATH}/`)) return next();
    const url = new URL(incoming.url, "http://localhost");
    if (incoming.method !== "GET") return sendError(outgoing, 405, "Method not allowed", { Allow: "GET" });
    const endpoint = findPopnixEndpoint(url.pathname.slice(POPNIX_RELAY_PATH.length));
    if (!endpoint) return sendError(outgoing, 404, "Unknown POPNIX endpoint");
    const upstream = buildUpstreamUrl(endpoint, url.searchParams);
    if (!upstream) return sendError(outgoing, 400, "Invalid POPNIX parameters");

    try {
      const entry = await client.get(upstream);
      const age = entry.age + Math.max(0, Math.floor((now() - entry.receivedAt) / 1000));
      const headers = {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": entry.upstreamStale ? "no-store" : entry.cacheControl,
        "X-Content-Type-Options": "nosniff",
        Age: String(age),
      };
      if (entry.upstreamCache) headers["X-Cache"] = entry.upstreamCache;
      outgoing.writeHead(200, headers).end(JSON.stringify(entry.payload));
    } catch (error) {
      const status = error.status >= 400 && error.status <= 599 ? error.status
        : error.reason === "timeout" ? 504 : error.reason === "busy" ? 503 : 502;
      const headers = error.retryAt > now() ? { "Retry-After": String(Math.ceil((error.retryAt - now()) / 1000)) } : {};
      sendError(outgoing, status, "POPNIX data unavailable", headers);
    }
  };
}
