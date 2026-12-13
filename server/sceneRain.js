import { MONITORING_POLL_MS } from "../src/config.js";
import { BANGKOK_RAIN } from "../src/data-sources.js";
import { numberOrNull } from "../src/data/adapters.js";
import { SCENE_RAIN_PATH, SCENE_RAIN_SITES } from "../src/lib/sceneRain.js";
import { fetchProviderJson, ProviderError } from "./providers/http.js";
import { createCache } from "./services/cache.js";
import { retryDeadline } from "./services/sourceManager.js";
import { parseObservationTime } from "./services/validation.js";

const BMA_UPDATE_URL = new URL(BANGKOK_RAIN.apiUrl);
const FRESH_MS = 15 * 60_000;

function observation(row, now) {
  if (row?.adjust !== 1 || row.status === 0) return null;
  const measuredAt = Date.parse(parseObservationTime(row.site_timestamp));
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

export function createSceneRainApi({ request = fetch, now = Date.now, log } = {}) {
  const cache = createCache({ maxEntries: 1, now });
  let failure;

  async function loadObservations() {
    if (failure?.retryAt > now()) throw failure;
    try {
      const entry = await fetchProviderJson(BMA_UPDATE_URL, { method: "POST", request, now, log, provider: "bma-rain" });
      if (!Array.isArray(entry.payload)) throw new ProviderError("invalid_structure");
      const observations = Object.fromEntries(Object.entries(SCENE_RAIN_SITES).map(([site, station]) => [
        site, entry.upstreamStale ? null : observation(entry.payload.find((row) => row?.rain_code === station.code), entry.receivedAt),
      ]));
      const result = { observations, cacheUntil: Math.min(entry.cacheUntil, entry.receivedAt + MONITORING_POLL_MS) };
      if (entry.cacheAllowed) cache.set("scene-rain", result, result.cacheUntil);
      failure = undefined;
      return result;
    } catch (error) {
      const attempts = (failure?.attempts ?? 0) + 1;
      failure = Object.assign(error, { attempts, retryAt: retryDeadline(error, now(), attempts) });
      throw failure;
    }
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
      const entry = cache.get("scene-rain") ?? await cache.singleFlight("scene-rain", loadObservations);
      const reading = entry.observations[site];
      const maxAge = reading ? Math.floor((Math.min(entry.cacheUntil, reading.measuredAt + FRESH_MS) - now()) / 1000) : 0;
      const headers = maxAge > 0 ? { "Cache-Control": `public, max-age=${maxAge}` } : undefined;
      return sendJson(outgoing, 200, { observation: reading }, headers);
    } catch (error) {
      const status = error.status === 429 ? 429 : error.reason === "timeout" ? 504 : 502;
      const headers = error.retryAt > now() ? { "Retry-After": String(Math.ceil((error.retryAt - now()) / 1000)) } : undefined;
      return sendJson(outgoing, status, { error: "BMA rainfall data unavailable" }, headers);
    }
  };
}
