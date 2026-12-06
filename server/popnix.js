import { REFRESH_MS } from "../src/config.js";
import { POPNIX_API, POPNIX_API_URL_BY_PATH, POPNIX_PATH_BY_RELAY_ROUTE, POPNIX_RELAY_PATH } from "../src/data-sources.js";
import { maxAgeSeconds, retryAfterMs } from "../src/data/http.js";

const WINDOW_VALUES = new Set(["30", "60", "180", "360", "1440"]);
const HISTORY_VALUES = new Set(["24", "72", "168", "720"]);
const STATION_ID = /^[1-9]\d{0,8}$/;
const QUERY_RULES = new Map([
  [POPNIX_API.overview.path, { w: { validate: (value) => WINDOW_VALUES.has(value), default: "60" } }],
  [POPNIX_API.history.path, {
    id: { validate: (value) => STATION_ID.test(value) },
    h: { validate: (value) => HISTORY_VALUES.has(value), default: "24" },
  }],
]);

function upstreamUrl(sourceUrl, query, rules) {
  if ([...query.keys()].some((key) => !Object.hasOwn(rules, key))) return null;
  const url = new URL(sourceUrl);
  for (const [key, rule] of Object.entries(rules)) {
    const requested = query.getAll(key);
    const value = requested[0] ?? rule.default;
    if (requested.length > 1 || value === undefined || !rule.validate(value)) return null;
    url.searchParams.set(key, value);
  }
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

    return { status, headers, body, expiresAt, receivedAt };
  }

  return async function relay(incoming, outgoing, next) {
    if (!incoming.url?.startsWith(`${POPNIX_RELAY_PATH}/`)) return next();
    const url = new URL(incoming.url ?? "/", "http://localhost");

    if (incoming.method !== "GET") {
      return sendError(outgoing, 405, "Method not allowed", { Allow: "GET" });
    }

    const route = url.pathname.slice(POPNIX_RELAY_PATH.length + 1);
    const path = POPNIX_PATH_BY_RELAY_ROUTE.get(route) ?? "/" + route;
    const sourceUrl = POPNIX_API_URL_BY_PATH.get(path);
    if (!sourceUrl) return sendError(outgoing, 404, "Unknown POPNIX endpoint");

    const upstream = upstreamUrl(sourceUrl, url.searchParams, QUERY_RULES.get(path) ?? {});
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
        if (!inFlight.has(key)) {
          const pending = requestUpstream(upstream).then((result) => {
            if (result.expiresAt > now()) {
              if (cache.size >= 64) cache.delete(cache.keys().next().value);
              cache.set(key, result);
            }
            return result;
          }).finally(() => inFlight.delete(key));
          inFlight.set(key, pending);
        }
        entry = await inFlight.get(key);
      }

      const age = Number(entry.headers.Age) + Math.max(0, Math.floor((now() - entry.receivedAt) / 1000));
      outgoing.writeHead(entry.status, { ...entry.headers, Age: String(age) }).end(entry.body);
    } catch (error) {
      const status = error.name === "TimeoutError" ? 504 : 502;
      sendError(outgoing, status, "POPNIX connection failed");
    }
  };
}
