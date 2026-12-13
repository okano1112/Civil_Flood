import { setTimeout as delay } from "node:timers/promises";
import { loadEnvFile } from "node:process";
import { alertIntervalMs, createAlertService } from "./alerts/service.js";
import { getMonitoringService } from "./monitoring.js";
import { createRainForecast } from "./providers/rainForecast.js";

try {
  loadEnvFile(new URL("../.env.local", import.meta.url));
} catch (error) {
  if (error.code !== "ENOENT") throw error;
}

async function runWorker(runCycle, intervalMs) {
  const shutdown = new AbortController();
  const requestShutdown = () => shutdown.abort();
  process.once("SIGTERM", requestShutdown);
  process.once("SIGINT", requestShutdown);

  try {
    while (!shutdown.signal.aborted) {
      const startedAt = Date.now();
      try {
        await runCycle();
      } catch {
        console.error(JSON.stringify({ event: "alert-worker", status: "error", reason: "check-failed" }));
      }

      // Finish the active cycle on shutdown. The signal also interrupts the sleep between cycles.
      if (shutdown.signal.aborted) break;
      const waitMs = Math.max(0, intervalMs - (Date.now() - startedAt));
      try {
        await delay(waitMs, undefined, { signal: shutdown.signal });
      } catch (error) {
        if (error.name !== "AbortError") throw error;
      }
    }
  } finally {
    process.off("SIGTERM", requestShutdown);
    process.off("SIGINT", requestShutdown);
  }
}

const env = process.env;
const getWater = () => getMonitoringService().getWater();
const getForecast = env.ALERT_RAIN_FORECAST_ENABLED === "true" ? createRainForecast() : undefined;
const alertsEnabled = env.ALERTS_ENABLED === "true";
const alerts = env.ALERT_RUNNER === "worker" ? createAlertService({ env, getWater, getForecast }) : null;

if (alertsEnabled && !alerts) {
  console.error(JSON.stringify({ event: "alert-worker", status: "error", reason: "configuration" }));
  process.exitCode = 1;
} else {
  const runCycle = alerts ? () => alerts.check() : getWater;
  await runWorker(runCycle, alertIntervalMs(env));
}
