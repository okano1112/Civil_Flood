function seconds(env, name, fallback, minimum, maximum) {
  const value = env[name];
  if (typeof value !== "string" || !/^\d+$/.test(value)) return fallback;
  const number = Number(value);
  return number >= minimum && number <= maximum ? number : fallback;
}

export function monitoringConfig(env) {
  const mode = ["popnix", "bma", "hybrid"].includes(env.DATA_SOURCE_MODE) ? env.DATA_SOURCE_MODE : "hybrid";
  const bmaEnabled = env.BMA_DIRECT_ENABLED === "true";
  const primary = env.PRIMARY_WATER_SOURCE === "bma" && bmaEnabled ? "bma" : "popnix";
  const sources = (mode === "hybrid" ? [primary, primary === "bma" ? "popnix" : "bma"] : [mode])
    .filter((source) => source !== "bma" || bmaEnabled);
  const freshWaterSeconds = seconds(env, "WATER_FRESH_SECONDS", 1200, 60, 7200);
  return {
    mode, bmaEnabled, sources, preferredSource: sources[0] ?? null,
    freshWaterSeconds,
    maxWaterSeconds: Math.max(freshWaterSeconds, seconds(env, "WATER_MAX_DISPLAY_SECONDS", 3600, 60, 86_400)),
    waterRefreshMs: seconds(env, "WATER_REFRESH_SECONDS", 300, 60, 1800) * 1000,
    rainRefreshMs: seconds(env, "RAIN_REFRESH_SECONDS", 600, 60, 1800) * 1000,
    riverRefreshMs: seconds(env, "RIVER_REFRESH_SECONDS", 600, 60, 1800) * 1000,
    historyMs: seconds(env, "HISTORY_CACHE_SECONDS", 900, 60, 3600) * 1000,
    rainFreshSeconds: seconds(env, "RAIN_FRESH_SECONDS", 3600, 120, 14_400),
    riverFreshSeconds: seconds(env, "RIVER_FRESH_SECONDS", 3600, 120, 14_400),
  };
}
