import { createSimulationTestApi } from "../simulation-test/api.js";
import { POPNIX_RELAY_PATH } from "../src/data-sources.js";
import { SCENE_RAIN_PATH } from "../src/lib/sceneRain.js";
import { SIMULATION_API_PATH } from "../src/simulation/model.js";
import { ADMIN_PATH, createAdminApi } from "./admin/api.js";
import { createAlertCheckApi } from "./alerts/check-api.js";
import { createLineAlertApi } from "./line.js";
import { createMonitoringApi } from "./monitoring-api.js";
import { createMonitoringService } from "./monitoring.js";
import { createPopnixClient } from "./providers/popnix.js";
import { createRainForecast } from "./providers/rainForecast.js";
import { createPopnixRelay } from "./popnix.js";
import { createSceneRainApi } from "./sceneRain.js";
import { createOverflowSimulationApi } from "./simulation-api.js";

export function createApiRouter({ env = process.env, request, now = Date.now, localSimulation = false } = {}) {
  const log = env.MONITORING_LOG === "off" ? undefined : (event) => console.info(JSON.stringify(event));
  // Keep one POPNIX client for both the dashboard and the old map routes.
  const popnixClient = createPopnixClient({ request, now, log });
  const service = createMonitoringService({ env, request, now, log, popnixClient });
  const monitoringApi = createMonitoringApi(service, now);
  const popnixApi = createPopnixRelay({ client: popnixClient, now });
  const sceneRainApi = createSceneRainApi({ request, now, log });
  const lineApi = createLineAlertApi(env);
  const overflowSimulationApi = createOverflowSimulationApi({ env, request, now, localSimulation });
  const simulationTestApi = createSimulationTestApi({ env, hosted: !localSimulation });
  const adminApi = createAdminApi({ env, request, now, localSimulation, getHistory: service.getHistoryResult, getWater: service.getWater });
  const getForecast = env.ALERT_RAIN_FORECAST_ENABLED === "true" ? createRainForecast({ request, now }) : undefined;
  const alertCheckApi = createAlertCheckApi(env, { getWater: service.getWater, getForecast, now });

  function routeOtherApi(incoming, outgoing, next) {
    const path = incoming.url.split("?", 1)[0];
    if (path.startsWith(`${POPNIX_RELAY_PATH}/`)) return popnixApi(incoming, outgoing, next);
    if (path.startsWith(SCENE_RAIN_PATH)) return sceneRainApi(incoming, outgoing, next);
    if (path === "/api/alerts/line") return lineApi(incoming, outgoing, next);
    if (path === "/api/alerts/check") return alertCheckApi(incoming, outgoing, next);
    if (path === SIMULATION_API_PATH) return overflowSimulationApi(incoming, outgoing);
    if (path === ADMIN_PATH) return adminApi(incoming, outgoing);
    if (path === "/api/simulation-test" || path === "/api/simulation-test/send-line"
      || (localSimulation && path === "/api/simulation-test/broadcast")) return simulationTestApi(incoming, outgoing, next);
    return next();
  }

  return async function apiRouter(incoming, outgoing, next) {
    try {
      if (!incoming.url?.startsWith("/api/")) return await next();

      return await monitoringApi(incoming, outgoing, () => routeOtherApi(incoming, outgoing, next));
    } catch {
      if (!outgoing.headersSent) outgoing.writeHead(500, { "Cache-Control": "no-store" });
      outgoing.end();
    }
  };
}
