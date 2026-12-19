import { CAMPUS, MONITORING } from "../src/config.js";
import { distanceKm } from "../src/lib/format.js";
import { createBmaProvider } from "./providers/bma.js";
import { createPopnixClient, createPopnixProvider } from "./providers/popnix.js";
import { ProviderError } from "./providers/http.js";
import { createCache } from "./services/cache.js";
import { monitoringConfig } from "./services/config.js";
import { createSourceManager, retryDeadline, unavailableWater } from "./services/sourceManager.js";
import { createMonitoringStore } from "./services/storage.js";

const CANAL_RAIN_RADIUS_KM = 3;

function iso(time) {
  return new Date(time).toISOString();
}

function stationWithFreshness(station, now, freshSeconds, upstreamStale) {
  const measuredAt = Date.parse(station.measuredAt);
  const freshForMs = freshSeconds * 1000;
  const freshUntil = measuredAt + freshForMs;
  const expiresAt = freshUntil + freshForMs;

  if (!Number.isFinite(measuredAt) || measuredAt > now || expiresAt <= now) {
    return { ...station, measuredAt: null, dataStatus: "unavailable", freshUntil: null, expiresAt: null };
  }

  const isStale = upstreamStale || station.online === false || now >= freshUntil;
  return {
    ...station,
    freshUntil: iso(freshUntil),
    expiresAt: iso(expiresAt),
    dataStatus: isStale ? "stale" : "fresh",
  };
}

function hasRain(station) {
  return [station.hour1, station.hour3, station.hour24].some(Number.isFinite);
}

function findCanalRainGauge(stations, canal) {
  let closest;
  let closestDistance = CANAL_RAIN_RADIUS_KM;
  for (const station of stations) {
    if (station.dataStatus !== "fresh" || station.online !== true || !Number.isFinite(station.hour1)) continue;

    const distance = distanceKm(canal, station);
    if (!Number.isFinite(distance) || distance > closestDistance) continue;

    // If two gauges are equally close, use the newer observation.
    if (!closest || distance < closestDistance || Date.parse(station.measuredAt) > Date.parse(closest.measuredAt)) {
      closest = station;
      closestDistance = distance;
    }
  }
  return closest;
}

function nearbyRain(stations, water) {
  const located = stations.filter((station) => Number.isFinite(station.lat) && Number.isFinite(station.lng));
  const byCampusDistance = [...located].sort((a, b) => distanceKm(CAMPUS, a) - distanceKm(CAMPUS, b));
  const nearest = byCampusDistance.slice(0, MONITORING.nearbyRainCount);

  if (!Number.isFinite(water?.latitude) || !Number.isFinite(water?.longitude)) return nearest;

  const canal = { lat: water.latitude, lng: water.longitude };
  const gauge = findCanalRainGauge(located, canal);
  if (gauge && !nearest.includes(gauge)) nearest.push(gauge);
  return nearest;
}

export function createMonitoringService({
  request = fetch,
  now = Date.now,
  env = process.env,
  providerOverrides = {},
  popnixClient,
  log = env.MONITORING_LOG === "off" ? undefined : (event) => console.info(JSON.stringify(event)),
  store,
} = {}) {
  const config = monitoringConfig(env);
  const cache = createCache({ now });
  const client = popnixClient ?? createPopnixClient({ request, now, log });
  const popnix = providerOverrides.popnix ?? createPopnixProvider({ client, now });
  const providers = { popnix, bma: providerOverrides.bma ?? undefined };
  if (providers.bma === undefined && config.bmaEnabled) {
    providers.bma = createBmaProvider({ request, now, log });
  }

  if (store === undefined && env.MONITORING_STORE_FILE && !env.VERCEL) {
    store = createMonitoringStore(env.MONITORING_STORE_FILE, { now });
  }

  const { getWaterResult, getStatus } = createSourceManager({ providers, config, now, cache, store, log, getHistoryResult });
  const cooldowns = new Map();

  async function readCachedData({ key, refreshMs, load, canUse, limitToUpstreamExpiry = false }) {
    const hit = cache.get(key);
    if (hit && canUse(hit)) return hit;

    // Requests for the same key wait on one upstream fetch.
    return cache.singleFlight(key, async () => {
      const cooldown = cooldowns.get(key);
      if (cooldown?.until > now()) return null;

      try {
        const entry = await load();
        if (!canUse(entry)) {
          const reason = entry.upstreamStale ? "stale_measurement" : "missing_measurement";
          throw new ProviderError(reason);
        }
        if (entry.cacheAllowed && entry.cacheUntil > entry.receivedAt) {
          let expiresAt = entry.receivedAt + refreshMs;
          if (limitToUpstreamExpiry) expiresAt = Math.min(expiresAt, entry.cacheUntil);
          cache.set(key, entry, expiresAt);
        }
        cooldowns.delete(key);
        return entry;
      } catch (error) {
        const failures = (cooldown?.failures ?? 0) + 1;
        const until = retryDeadline(error, now(), failures);
        cooldowns.set(key, { failures, until });
        log?.({
          event: "provider_failure",
          provider: "popnix",
          category: key,
          httpStatus: error.status,
          reason: error.reason ?? "invalid_structure",
        });
        return null;
      }
    });
  }

  function readStations(entry, kind) {
    if (!entry) return [];

    const currentTime = now();
    const isRain = kind === "rain";
    const freshSeconds = isRain ? config.rainFreshSeconds : config.riverFreshSeconds;
    const stations = entry.stations ?? [];
    return stations.map((station) => {
      const reading = stationWithFreshness(station, currentTime, freshSeconds, entry.upstreamStale);
      const hasReading = isRain ? hasRain(station) : Number.isFinite(station.waterLevel);

      if (hasReading && reading.dataStatus !== "unavailable") return reading;
      reading.dataStatus = "unavailable";
      if (isRain) {
        reading.hour1 = null;
        reading.hour3 = null;
        reading.hour24 = null;
      } else {
        reading.waterLevel = null;
      }
      return reading;
    });
  }

  function loadRainfall() {
    return readCachedData({
      key: "rain",
      refreshMs: config.rainRefreshMs,
      load: popnix.fetchRain,
      canUse: (entry) => readStations(entry, "rain").some((station) => station.dataStatus !== "unavailable"),
    });
  }

  function loadRiver() {
    return readCachedData({
      key: "river",
      refreshMs: config.riverRefreshMs,
      load: popnix.fetchRiver,
      canUse: (entry) => readStations(entry, "river").some((station) => station.dataStatus !== "unavailable"),
    });
  }

  function seriesResult(entry, kind, water) {
    const isRain = kind === "rain";
    let stations = readStations(entry, kind);
    if (isRain) stations = nearbyRain(stations, water);

    let dataStatus = "unavailable";
    let cacheUntil = entry?.cacheUntil ?? 0;
    for (const station of stations) {
      if (station.dataStatus === "fresh") {
        dataStatus = "fresh";
        cacheUntil = Math.min(cacheUntil, Date.parse(station.freshUntil));
      } else if (station.dataStatus === "stale") {
        if (dataStatus === "unavailable") dataStatus = "stale";
        cacheUntil = Math.min(cacheUntil, Date.parse(station.expiresAt));
      }
    }

    const value = {
      stations,
      source: "popnix",
      dataStatus,
      unit: isRain ? "mm" : "m",
      fetchedAt: entry ? iso(entry.receivedAt) : null,
    };
    if (!isRain) {
      value.selectedStationCode = MONITORING.riverStation.code;
      value.verticalDatum = stations[0]?.verticalDatum ?? null;
    }
    if (dataStatus !== "fresh" || !entry?.cacheAllowed) cacheUntil = 0;

    const retryAt = dataStatus === "unavailable" ? (cooldowns.get(kind)?.until ?? 0) : 0;
    return { value, cacheUntil, retryAt };
  }

  async function getRiverResult() {
    const entry = await loadRiver();
    return seriesResult(entry, "river");
  }

  async function getRainResult() {
    const entry = await loadRainfall();
    return seriesResult(entry, "rain");
  }

  async function getHistoryResult(hours) {
    const key = `history:popnix:${hours}`;
    const entry = await readCachedData({
      key,
      refreshMs: config.historyMs,
      load: () => popnix.fetchHistory(hours),
      canUse: (result) => !result.upstreamStale && result.value.points.length > 0,
      limitToUpstreamExpiry: true,
    });

    if (!entry) return { value: null, cacheUntil: 0, retryAt: cooldowns.get(key)?.until ?? 0 };
    return { value: entry.value, cacheUntil: entry.cacheAllowed ? entry.cacheUntil : 0, retryAt: 0 };
  }

  async function getDashboardResult() {
    // Read the three categories in parallel and keep the categories that succeeded.
    const [water, river, rain] = await Promise.allSettled([
      getWaterResult(), loadRiver(), loadRainfall(),
    ]);

    const canal = water.status === "fulfilled" ? water.value : unavailableWater(config.preferredSource);

    const riverEntry = river.status === "fulfilled" ? river.value : null;
    const rainEntry = rain.status === "fulfilled" ? rain.value : null;
    const riverResult = seriesResult(riverEntry, "river");
    const rainResult = seriesResult(rainEntry, "rain", canal.value);

    const states = [canal.value.dataStatus, riverResult.value.dataStatus, rainResult.value.dataStatus];
    let status = "partial";
    let cacheUntil = 0;
    let retryAt = 0;

    if (states.every((state) => state === "fresh")) {
      status = "fresh";
      cacheUntil = Math.min(canal.cacheUntil, riverResult.cacheUntil, rainResult.cacheUntil);
    } else if (states.every((state) => state === "unavailable")) {
      status = "unavailable";
      const retryDeadlines = [canal.retryAt, riverResult.retryAt, rainResult.retryAt];
      const currentTime = now();
      if (retryDeadlines.every((deadline) => deadline > currentTime)) {
        retryAt = Math.min(...retryDeadlines);
      }
    }

    const value = {
      generatedAt: iso(now()),
      status,
      water: canal.value,
      river: riverResult.value,
      rainfall: rainResult.value,
    };
    if (retryAt) value.retryAt = iso(retryAt);

    return { value, cacheUntil, retryAt };
  }

  async function getWater() {
    const result = await getWaterResult();
    return result.value;
  }

  async function getDashboard() {
    const result = await getDashboardResult();
    return result.value;
  }

  function getSystemStatus() {
    return {
      mode: config.mode,
      preferredSource: config.preferredSource,
      bmaDirectEnabled: config.bmaEnabled,
      providers: getStatus(),
      cache: cache.status(),
    };
  }

  return { getWater, getDashboard, getWaterResult, getDashboardResult, getRiverResult, getRainResult, getHistoryResult, getSystemStatus };
}

let instance;
export function getMonitoringService() {
  instance ??= createMonitoringService();
  return instance;
}
