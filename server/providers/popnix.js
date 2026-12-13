import { HISTORY_RANGES, MONITORING } from "../../src/config.js";
import { POPNIX_API } from "../../src/data-sources.js";
import { adaptRain, adaptRiver, selectRiverStation } from "../../src/data/adapters.js";
import { createCache } from "../services/cache.js";
import { observationNumber, parseObservationTime } from "../services/validation.js";
import { fetchProviderJson, ProviderError } from "./http.js";

export const STATION_ID = String(MONITORING.primaryStationId);
export const HISTORY_HOURS = HISTORY_RANGES.map(({ hours }) => String(hours));
export const POPNIX_DATUM = "MSL";

const trends = { up: "up", down: "down", flat: "flat" };

function endpointUrl(name, params) {
  const url = new URL(POPNIX_API[name].url);
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
  return url;
}

export function createPopnixClient({ request = fetch, now = Date.now, log } = {}) {
  const cache = createCache({ now });
  let blockedUntil = 0;
  let blockedStatus;
  let active = 0;
  const requestTimes = [];

  async function get(url) {
    const cached = cache.get(url.href);
    if (cached) {
      log?.({ event: "cache", provider: "popnix", result: "hit" });
      return cached;
    }
    return cache.singleFlight(url.href, async () => {
      if (now() < blockedUntil) throw new ProviderError("cooldown", { status: blockedStatus, retryAt: blockedUntil });
      if (active >= 8) throw new ProviderError("busy");
      const current = now();
      while (requestTimes.length && requestTimes[0] <= current - 60_000) requestTimes.shift();
      if (requestTimes.length >= 60) {
        throw new ProviderError("local_rate_limit", { status: 429, retryAt: requestTimes[0] + 60_000 });
      }
      requestTimes.push(current);
      active++;
      log?.({ event: "cache", provider: "popnix", result: "miss" });
      try {
        const entry = await fetchProviderJson(url, { request, now, log, provider: "popnix" });
        if (entry.cacheAllowed) cache.set(url.href, entry, entry.cacheUntil);
        return entry;
      } catch (error) {
        if (error.status === 403 || error.status === 429) {
          const delay = error.status === 403 ? 3_600_000 : 60_000;
          const retryAt = Math.max(blockedUntil, now() + delay, error.retryAt ?? 0);
          if (retryAt > blockedUntil) blockedStatus = error.status;
          blockedUntil = retryAt;
          error.retryAt = blockedUntil;
        }
        throw error;
      } finally {
        active--;
      }
    });
  }

  return { get, getStatus: () => ({ cache: cache.status(), coolingDown: now() < blockedUntil }) };
}

export function createPopnixProvider({ request, now = Date.now, log, client = createPopnixClient({ request, now, log }) } = {}) {
  async function fetchLatest() {
    const entry = await client.get(endpointUrl("overview", { w: MONITORING.comparisonMinutes }));
    const { payload } = entry;
    if (!Array.isArray(payload?.stations)) throw new ProviderError("invalid_structure");
    const stations = payload.stations.filter((row) => String(row?.id) === STATION_ID);
    if (stations.length !== 1) throw new ProviderError(stations.length === 0 ? "missing_station" : "duplicate_station");
    const station = stations[0];
    const stationName = typeof station.name === "string" ? station.name.trim() : "";
    if (!stationName || !MONITORING.canalNames.includes(station.river ?? stationName)) {
      throw new ProviderError("invalid_station");
    }
    const latitude = observationNumber(station.lat);
    const longitude = observationNumber(station.lng);
    const coordinatesValid = latitude !== null && longitude !== null && Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180;
    return {
      ...metadata(entry),
      upstreamStale: entry.upstreamStale || payload.summary?.stale === true
        || payload.summary?.scrape_failing === true || station.online === false,
      measurement: {
        stationId: STATION_ID, providerStationId: STATION_ID, stationName,
        latitude: coordinatesValid ? latitude : null, longitude: coordinatesValid ? longitude : null,
        waterLevel: observationNumber(station.wl),
        warningLevel: observationNumber(station.warn), criticalLevel: observationNumber(station.crit),
        bankLevel: observationNumber(station.bank), leftBankLevel: null, rightBankLevel: null,
        bedLevel: observationNumber(station.bed), unit: "m", verticalDatum: POPNIX_DATUM,
        measuredAt: parseObservationTime(station.measured_at),
        fetchedAt: new Date(entry.receivedAt).toISOString(),
        online: typeof station.online === "boolean" ? station.online : null,
        delta: observationNumber(station.delta),
        trend: Object.hasOwn(trends, station.trend) ? trends[station.trend] : null,
      },
    };
  }

  async function fetchHistory(hours) {
    if (!HISTORY_HOURS.includes(String(hours))) throw new ProviderError("invalid_history");
    const entry = await client.get(endpointUrl("history", { id: STATION_ID, h: hours }));
    const { payload } = entry;
    if (String(payload?.id) !== STATION_ID || String(payload?.hours) !== String(hours) || !Array.isArray(payload.points)) {
      throw new ProviderError("invalid_history");
    }
    const unique = new Map();
    for (const row of payload.points) {
      const measuredAt = parseObservationTime(row?.t);
      const waterLevel = observationNumber(row?.wl);
      if (measuredAt && Date.parse(measuredAt) <= now() && waterLevel !== null) {
        unique.set(measuredAt, { measuredAt, waterLevel, min: observationNumber(row.mn), max: observationNumber(row.mx) });
      }
    }
    return {
      ...metadata(entry),
      value: {
        stationId: STATION_ID, hours: Number(hours), aggregated: Number(hours) > 72, source: "popnix", unit: "m",
        verticalDatum: POPNIX_DATUM, fetchedAt: new Date(entry.receivedAt).toISOString(),
        points: [...unique.values()].sort((a, b) => a.measuredAt.localeCompare(b.measuredAt)),
      },
    };
  }

  async function fetchRiver() {
    const entry = await client.get(endpointUrl("river", {}));
    const { summary, stations } = adaptRiver(entry.payload);
    const station = selectRiverStation(stations);
    if (!station) throw new ProviderError("missing_station");
    const original = entry.payload.stations.find((row) => row?.code === station.code);
    return { ...metadata(entry), upstreamStale: entry.upstreamStale || summary.stale || summary.scrapeFailing,
      stations: [{
        ...station, measuredAt: parseObservationTime(original?.measured_at),
        waterLevel: observationNumber(station.waterLevel), bank: observationNumber(station.bank),
        unit: "m", verticalDatum: POPNIX_DATUM,
      }],
    };
  }

  async function fetchRain() {
    const entry = await client.get(endpointUrl("rain", {}));
    const { summary, stations } = adaptRain(entry.payload);
    const times = new Map(entry.payload.stations.map((row) => [row?.code, parseObservationTime(row?.measured_at)]));
    const rain = (value) => value !== null && value >= 0 ? value : null;
    return { ...metadata(entry), upstreamStale: entry.upstreamStale || summary.stale || summary.scrapeFailing,
      stations: stations.map((station) => ({
        ...station, measuredAt: times.get(station.code) ?? null,
        hour1: rain(station.hour1), hour3: rain(station.hour3), hour24: rain(station.hour24), unit: "mm",
      })),
    };
  }

  return { id: "popnix", fetchLatest, fetchHistory, fetchRiver, fetchRain, getProviderStatus: client.getStatus };
}

function metadata({ payload: _payload, ...entry }) {
  return entry;
}
