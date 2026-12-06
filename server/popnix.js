import { REFRESH_MS } from "../src/config.js";
import { findPopnixEndpoint, POPNIX_API, POPNIX_RELAY_PATH } from "../src/data-sources.js";
import { maxAgeSeconds, retryAfterMs } from "../src/data/http.js";

const WINDOW_VALUES = ["30", "60", "180", "360", "1440"];
const HISTORY_VALUES = ["24", "72", "168", "720"];
const STATION_ID = /^[1-9]\d{0,8}$/;

function hasInvalidParameters(query, allowedKeys) {
  for (const key of query.keys()) {
    if (!allowedKeys.includes(key) || query.getAll(key).length > 1) return true;
  }
  return false;
}

function buildUpstreamUrl(endpoint, query) {
  const url = new URL(endpoint.url);

  if (endpoint.path === POPNIX_API.overview.path) {
    const minutes = query.get("w") ?? "60";
    if (hasInvalidParameters(query, ["w"]) || !WINDOW_VALUES.includes(minutes)) return null;
    url.searchParams.set("w", minutes);
    return url;
  }

  if (endpoint.path === POPNIX_API.history.path) {
    const id = query.get("id");
    const hours = query.get("h") ?? "24";
    if (hasInvalidParameters(query, ["id", "h"]) || id === null || !STATION_ID.test(id) || !HISTORY_VALUES.includes(hours)) {
      return null;
    }
    url.searchParams.set("id", id);
    url.searchParams.set("h", hours);
    return url;
  }

  // แม่น้ำ ฝน และถนนไม่มีพารามิเตอร์
  if (query.size > 0) return null;
  return url;
}

function sendError(response, status, message, headers) {
  response.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    ...headers,
  }).end(JSON.stringify({ error: message }));
}

function isValidJson(body) {
  try {
    JSON.parse(body);
    return true;
  } catch {
    return false;
  }
}

export function createPopnixRelay({ request = fetch, now = Date.now } = {}) {
  const cache = new Map();
  const inFlight = new Map();
  let blockedUntil = 0;

  async function requestUpstream(url) {
    const upstream = await request(url, {
      redirect: "error",
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(12_000),
    });

    const receivedAt = now();
    const retryAfter = upstream.headers.get("Retry-After");
    if (upstream.status === 429) {
      const retryAt = receivedAt + Math.max(REFRESH_MS, retryAfterMs(retryAfter, receivedAt));
      blockedUntil = Math.max(blockedUntil, retryAt);
    }

    const type = upstream.headers.get("Content-Type") ?? "";
    const rawBody = await upstream.text();
    const isJson = type.toLowerCase().includes("application/json") && isValidJson(rawBody);
    const status = upstream.ok && !isJson ? 502 : upstream.status;
    const cacheControl = upstream.headers.get("Cache-Control") ?? "no-store";
    const age = Math.max(0, Number(upstream.headers.get("Age")) || 0);
    const body = isJson ? rawBody : JSON.stringify({ error: "POPNIX did not return JSON" });
    const headers = {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": status === 200 ? cacheControl : "no-store",
      Age: String(age),
    };
    const upstreamCache = upstream.headers.get("X-Cache");
    if (upstreamCache) headers["X-Cache"] = upstreamCache;
    if (retryAfter) headers["Retry-After"] = retryAfter;

    const maxAge = maxAgeSeconds(cacheControl);
    const sharedCacheAllowed = !/(?:^|,)\s*(?:private|no-store|no-cache)(?:[=\s,]|$)/i.test(cacheControl);
    const expiresAt = status === 200 && sharedCacheAllowed
      ? receivedAt + Math.max(0, maxAge - age) * 1000 : receivedAt;

    const entry = { status, headers, body, expiresAt, receivedAt };
    if (entry.expiresAt > now()) {
      if (cache.size >= 64) cache.delete(cache.keys().next().value);
      cache.set(url.href, entry);
    }
    return entry;
  }

  return async function relay(incoming, outgoing, next) {
    if (!incoming.url?.startsWith(`${POPNIX_RELAY_PATH}/`)) return next();
    const url = new URL(incoming.url ?? "/", "http://localhost");

    if (incoming.method !== "GET") {
      return sendError(outgoing, 405, "Method not allowed", { Allow: "GET" });
    }

    const path = url.pathname.slice(POPNIX_RELAY_PATH.length);
    const endpoint = findPopnixEndpoint(path);
    if (!endpoint) return sendError(outgoing, 404, "Unknown POPNIX endpoint");

    const upstream = buildUpstreamUrl(endpoint, url.searchParams);
    if (!upstream) return sendError(outgoing, 400, "Invalid POPNIX parameters");

    const key = upstream.href;
    let entry = cache.get(key);
    if (entry && now() >= entry.expiresAt) {
      cache.delete(key);
      entry = undefined;
    }
    if (!entry && now() < blockedUntil) {
      return sendError(outgoing, 429, "POPNIX requests are temporarily rate limited", {
        "Retry-After": String(Math.ceil((blockedUntil - now()) / 1000)),
      });
    }

    try {
      if (!entry) {
        // ให้คำขอพร้อมกันใช้ผลลัพธ์จาก Promise เดียวกัน
        let pending = inFlight.get(key);
        if (!pending) {
          pending = requestUpstream(upstream).finally(() => inFlight.delete(key));
          inFlight.set(key, pending);
        }
        entry = await pending;
      }

      const age = Number(entry.headers.Age) + Math.max(0, Math.floor((now() - entry.receivedAt) / 1000));
      outgoing.writeHead(entry.status, { ...entry.headers, Age: String(age) }).end(entry.body);
    } catch (error) {
      const status = error.name === "TimeoutError" ? 504 : 502;
      sendError(outgoing, status, "POPNIX connection failed");
    }
  };
}
