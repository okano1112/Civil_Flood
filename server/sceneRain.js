import { REFRESH_MS } from "../src/config.js";
import { BANGKOK_RAIN } from "../src/data-sources.js";
import { numberOrNull } from "../src/data/adapters.js";
import { retryAfterMs } from "../src/data/http.js";
import { SCENE_RAIN_PATH, SCENE_RAIN_SITES } from "../src/lib/sceneRain.js";

const BMA_UPDATE_URL = new URL(BANGKOK_RAIN.apiUrl);

function observation(row, now) {
  if (row?.adjust !== 1 || row.status === 0 || typeof row.site_timestamp !== "string") return null;
  const measuredAt = Number(/^\/Date\((\d+)\)\/$/.exec(row.site_timestamp)?.[1]);
  const mm = numberOrNull(row.rf5min);
  return Number.isFinite(measuredAt) && measuredAt <= now && mm !== null && mm >= 0
    ? { measuredAt, mm }
    : null;
}

function sendJson(response, status, body, headers) {
  response.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    ...headers,
  }).end(JSON.stringify(body));
}

export function createSceneRainApi({ request = fetch, now = Date.now } = {}) {
  let cached;
  let pending;

  async function loadObservations() {
    // The public map uses this read-only POST to refresh all rain gauges.
    const upstream = await request(BMA_UPDATE_URL, {
      method: "POST",
      body: "",
      redirect: "error",
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(12_000),
    });
    if (upstream.status === 429) {
      const receivedAt = now();
      const delay = retryAfterMs(upstream.headers.get("Retry-After"), receivedAt);
      return { status: 429, expiresAt: receivedAt + Math.max(delay, REFRESH_MS) };
    }
    if (!upstream.ok) throw new Error("BMA rainfall request failed");
    const rows = await upstream.json();
    if (!Array.isArray(rows)) throw new Error("Invalid BMA rainfall response");
    const receivedAt = now();
    const observations = Object.fromEntries(Object.entries(SCENE_RAIN_SITES).map(([site, station]) => [
      site, observation(rows.find((row) => row?.rain_code === station.code), receivedAt),
    ]));
    return { status: 200, observations, expiresAt: receivedAt + REFRESH_MS };
  }

  return async function sceneRainApi(incoming, outgoing, next) {
    if (!incoming.url?.startsWith(SCENE_RAIN_PATH)) return next();
    const url = new URL(incoming.url, "http://localhost");
    if (url.pathname !== SCENE_RAIN_PATH) return next();
    if (incoming.method !== "GET") {
      return sendJson(outgoing, 405, { error: "Method not allowed" }, { Allow: "GET" });
    }

    const site = url.searchParams.get("site");
    if (url.searchParams.size !== 1 || !Object.hasOwn(SCENE_RAIN_SITES, site)) {
      return sendJson(outgoing, 400, { error: "Unknown rain monitoring site" });
    }

    try {
      let entry = cached;
      if (!entry || entry.expiresAt <= now()) {
        if (!pending) {
          pending = loadObservations().then((loaded) => {
            cached = loaded;
            return loaded;
          }).finally(() => { pending = undefined; });
        }
        entry = await pending;
      }
      if (entry.status === 429) {
        const retryAfter = Math.max(0, Math.ceil((entry.expiresAt - now()) / 1000));
        return sendJson(outgoing, 429, { error: "BMA rainfall requests are rate limited" }, { "Retry-After": String(retryAfter) });
      }
      const maxAge = Math.max(0, Math.floor((entry.expiresAt - now()) / 1000));
      return sendJson(outgoing, 200, { observation: entry.observations[site] }, { "Cache-Control": `public, max-age=${maxAge}` });
    } catch (error) {
      const status = error.name === "TimeoutError" ? 504 : 502;
      return sendJson(outgoing, status, { error: "BMA rainfall connection failed" });
    }
  };
}
