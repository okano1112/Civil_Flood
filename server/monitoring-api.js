import { HISTORY_HOURS, STATION_ID } from "./providers/popnix.js";
import { getMonitoringService } from "./monitoring.js";

const HISTORY_PATH = "/api/water-level/history";
const STATUS_PATH = "/api/system/status";

function sendJson(response, status, value, headers = {}) {
  response.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "Vercel-CDN-Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    ...headers,
  }).end(JSON.stringify(value));
}

function readHistoryHours(params) {
  const stations = params.getAll("stationId");
  const ranges = params.getAll("hours");
  if (params.size !== stations.length + ranges.length || stations.length > 1 || ranges.length > 1) return null;

  const stationId = stations[0] ?? STATION_ID;
  const hours = ranges[0] ?? "24";
  if (stationId !== STATION_ID || !HISTORY_HOURS.includes(hours)) return null;
  return hours;
}

export function createMonitoringApi(service = getMonitoringService(), now = Date.now) {
  const routes = {
    "/api/dashboard": { read: service.getDashboardResult, maxCacheSeconds: 120 },
    "/api/water-level/latest": { read: service.getWaterResult, maxCacheSeconds: 120 },
    "/api/rainfall/latest": { read: service.getRainResult, maxCacheSeconds: 300 },
    "/api/river/latest": { read: service.getRiverResult, maxCacheSeconds: 300 },
    [HISTORY_PATH]: { read: service.getHistoryResult, maxCacheSeconds: 900 },
    [STATUS_PATH]: { read: service.getSystemStatus },
  };

  return async function monitoringApi(request, response, next = () => sendJson(response, 404, { error: "Unknown API route" })) {
    if (!request.url?.startsWith("/api/")) return next();
    const { pathname, searchParams } = new URL(request.url, "http://localhost");
    if (!Object.hasOwn(routes, pathname)) return next();
    if (request.method !== "GET") {
      return sendJson(response, 405, { error: "Method not allowed" }, { Allow: "GET" });
    }

    let hours;
    if (pathname === HISTORY_PATH) {
      hours = readHistoryHours(searchParams);
      if (hours === null) return sendJson(response, 400, { error: "Invalid station or history range" });
    } else if (searchParams.size) {
      return sendJson(response, 400, { error: "Unexpected query parameters" });
    }

    const route = routes[pathname];
    try {
      if (pathname === STATUS_PATH) return sendJson(response, 200, route.read());

      const { value, cacheUntil, retryAt } = await route.read(hours);
      const currentTime = now();
      const headers = {};
      if (retryAt > currentTime) headers["Retry-After"] = String(Math.ceil((retryAt - currentTime) / 1000));

      if (!value) return sendJson(response, 503, { error: "Measurements unavailable" }, headers);
      if (value.dataStatus === "unavailable") return sendJson(response, 503, value, headers);

      const availableSeconds = Math.floor((cacheUntil - currentTime) / 1000);
      const cacheSeconds = Math.min(route.maxCacheSeconds, availableSeconds);
      if (cacheSeconds > 0 && !request.headers?.authorization) {
        headers["Cache-Control"] = "public, max-age=0, must-revalidate";
        headers["Vercel-CDN-Cache-Control"] = `public, s-maxage=${cacheSeconds}`;
      }
      return sendJson(response, 200, value, headers);
    } catch {
      return sendJson(response, 503, { error: "Measurements unavailable" });
    }
  };
}

let handler;
export default function handleMonitoring(request, response) {
  handler ??= createMonitoringApi();
  return handler(request, response);
}
