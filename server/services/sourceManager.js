import { STATION_ID } from "../providers/popnix.js";
import { ProviderError } from "../providers/http.js";
import { validateWater, waterStatus } from "./validation.js";
import { applyBangBuaPolicy, bangBuaBand, CRITICAL_CM, isBangBuaStation, RELEASE_CM } from "../../src/lib/bangBua.js";

const FORBIDDEN_COOLDOWN_MS = 60 * 60_000;
const RATE_LIMIT_COOLDOWN_MS = 60_000;
const FIRST_FAILURE_COOLDOWN_MS = 15_000;
const MAX_FAILURE_COOLDOWN_MS = 5 * 60_000;

function iso(timestamp) {
  return new Date(timestamp).toISOString();
}

function measuredTime(entry) {
  return Date.parse(entry.measurement.measuredAt);
}

export function unavailableWater(preferredSource, lastSuccessfulAt = null) {
  return {
    value: {
      stationId: STATION_ID,
      providerStationId: null,
      stationName: null,
      latitude: null,
      longitude: null,
      source: null,
      waterLevel: null,
      warningLevel: null,
      criticalLevel: null,
      bankLevel: null,
      leftBankLevel: null,
      rightBankLevel: null,
      bedLevel: null,
      unit: "m",
      verticalDatum: null,
      measuredAt: null,
      fetchedAt: null,
      lastSuccessfulAt,
      ageSeconds: null,
      freshUntil: null,
      expiresAt: null,
      waterStatus: "unknown",
      dataStatus: "unavailable",
      isStale: false,
      preferredSource,
      failover: false,
      trend: null,
      delta: null,
    },
    cacheUntil: 0,
  };
}

export function retryDeadline(error, now, failureCount) {
  let delay;
  if (error.status === 403) {
    delay = FORBIDDEN_COOLDOWN_MS;
  } else if (error.status === 429) {
    delay = RATE_LIMIT_COOLDOWN_MS;
  } else {
    const exponent = Math.min(failureCount - 1, 5);
    delay = Math.min(MAX_FAILURE_COOLDOWN_MS, FIRST_FAILURE_COOLDOWN_MS * 2 ** exponent);
  }
  return Math.max(now + delay, error.retryAt ?? 0);
}

export function createSourceManager({ providers, config, now, cache, store, log, getHistoryResult }) {
  const { sources, preferredSource, freshWaterSeconds, maxWaterSeconds, waterRefreshMs } = config;
  const lastKnownGood = new Map();
  const staleReadings = new Map();
  const providerHealth = new Map();
  let restorePromise;
  let lastSuccessfulAt = null;
  let lastBand;
  const freshMs = freshWaterSeconds * 1000;
  const displayMs = maxWaterSeconds * 1000;

  // A cold serverless instance can recover the direction from the last decisive
  // observation. Avoid an extra lookup outside the narrow hysteresis interval.
  async function previousBand(measurement, measuredAt) {
    if (lastBand?.at === measuredAt) return lastBand.previous;
    const prior = lastBand?.at < measuredAt ? lastBand : null;
    const cm = measurement.waterLevel * 100;
    if (cm > RELEASE_CM && cm < CRITICAL_CM && measurement.source === "popnix"
      && getHistoryResult && (!prior || measuredAt - prior.at > freshMs)) {
      let timer;
      try {
        const history = await Promise.race([
          getHistoryResult(24),
          new Promise(resolve => { timer = setTimeout(resolve, 1200); }),
        ]);
        const series = history?.value;
        if (isBangBuaStation(series) && !series.aggregated && series.source === "popnix") {
          const decisive = series.points.findLast(point => {
            const at = Date.parse(point.measuredAt);
            const level = point.waterLevel * 100;
            return at < measuredAt && (!prior || at > prior.at) && Number.isFinite(point.waterLevel)
              && (level <= RELEASE_CM || level >= CRITICAL_CM);
          });
          if (decisive) return bangBuaBand(decisive.waterLevel * 100);
        }
      } catch {
        // A history outage must not suppress a fresh observation.
      } finally {
        clearTimeout(timer);
      }
    }
    return prior?.band ?? "normal";
  }

  async function restoreFromStore() {
    try {
      const [savedReadings, savedHealth] = await Promise.all([store.readLatest(), store.readProviderHealth()]);
      for (const source of sources) {
        const health = savedHealth[source];
        if (health?.cooldownUntil > now()) providerHealth.set(source, health);

        const saved = savedReadings[source];
        if (!saved) continue;
        try {
          const measurement = validateWater({ measurement: saved }, now(), STATION_ID, source);
          updateLastSuccessfulAt(measurement.fetchedAt);
          if (now() - Date.parse(measurement.measuredAt) < displayMs) {
            lastKnownGood.set(source, { measurement, cacheUntil: 0 });
          }
        } catch {
          log?.({ event: "storage", provider: source, reason: "invalid_observation" });
        }
      }
    } catch {
      log?.({ event: "storage", reason: "read_failed" });
    }
  }

  async function record(source, details) {
    if (!store) return;
    try {
      await store.record(source, { ...details, health: providerHealth.get(source) });
    } catch {
      log?.({ event: "storage", provider: source, reason: "write_failed" });
    }
  }

  function updateLastSuccessfulAt(fetchedAt) {
    if (!lastSuccessfulAt || fetchedAt > lastSuccessfulAt) lastSuccessfulAt = fetchedAt;
  }

  function newestDisplayable(entries) {
    const oldest = now() - displayMs;
    let newest;
    let newestTime = -Infinity;
    for (const entry of entries) {
      if (!entry) continue;
      const measuredAt = measuredTime(entry);
      // Equal timestamps keep the entry encountered first.
      if (measuredAt > oldest && measuredAt > newestTime) {
        newest = entry;
        newestTime = measuredAt;
      }
    }
    return newest;
  }

  async function readProvider(source) {
    const key = `water:${source}`;
    const cached = cache.get(key);
    if (cached) {
      log?.({ event: "cache", provider: source, category: "water", result: "hit" });
      return { entry: cached, fresh: true };
    }
    const previousHealth = providerHealth.get(source);
    const previousGood = lastKnownGood.get(source);
    if (previousHealth?.cooldownUntil > now()) {
      const entry = newestDisplayable([previousGood, staleReadings.get(source)]);
      return { entry, fresh: false };
    }
    let entry;
    try {
      const result = await providers[source].fetchLatest();
      const measurement = validateWater(result, now(), STATION_ID, source);
      const measuredAt = Date.parse(measurement.measuredAt);
      const ageMs = now() - measuredAt;
      if (ageMs >= displayMs) throw new ProviderError("expired_measurement");
      if (previousGood && measuredTime(previousGood) > measuredAt) {
        throw new ProviderError("older_measurement");
      }

      entry = { ...result, measurement };
      if (result.upstreamStale || ageMs >= freshMs) {
        if (result.cacheAllowed) {
          staleReadings.set(source, newestDisplayable([entry, staleReadings.get(source)]));
        }
        throw new ProviderError("stale_measurement");
      }

      staleReadings.delete(source);
      updateLastSuccessfulAt(measurement.fetchedAt);
      providerHealth.set(source, { state: "healthy", failures: 0, cooldownUntil: 0 });

      const fetchedAt = Date.parse(measurement.fetchedAt);
      if (result.cacheAllowed) {
        lastKnownGood.set(source, entry);
        // This is retention of the observation at our polling cadence. The raw
        // response and CDN remain bounded by the upstream cache expiry.
        if (result.cacheUntil > fetchedAt) {
          const expiresAt = Math.min(fetchedAt + waterRefreshMs, measuredAt + freshMs);
          cache.set(key, entry, expiresAt);
        }
      }

      log?.({ event: "cache", provider: source, category: "water", result: "miss", measurementAgeSeconds: Math.floor(ageMs / 1000) });
      await record(source, { measurement: result.cacheAllowed ? measurement : undefined });
      return { entry, fresh: true };
    } catch (error) {
      const failures = (previousHealth?.failures ?? 0) + 1;
      const reason = error.reason ?? "upstream_failure";
      providerHealth.set(source, {
        state: "cooldown", failures, cooldownUntil: retryDeadline(error, now(), failures),
        reason,
      });
      log?.({
        event: "provider_failure", provider: source, httpStatus: error.status, reason,
        measurementAgeSeconds: entry ? Math.floor((now() - measuredTime(entry)) / 1000) : undefined,
      });
      await record(source);
      const latest = newestDisplayable([lastKnownGood.get(source), staleReadings.get(source), entry]);
      return { entry: latest, fresh: false };
    }
  }

  async function selectWater() {
    if (store) {
      restorePromise ??= restoreFromStore();
      await restorePromise;
    }

    let freshReading;
    const observed = [];
    for (const source of sources) {
      const { entry, fresh } = await readProvider(source);
      if (entry) observed.push(entry);
      if (!fresh) continue;
      if (!freshReading || measuredTime(entry) > measuredTime(freshReading)) freshReading = entry;

      // Skip the fallback when the fresh reading is at least as recent as the
      // retained readings. Otherwise the fallback might supply a newer one.
      const latest = newestDisplayable([freshReading, ...lastKnownGood.values()]);
      if (latest === freshReading) break;
    }

    // A new stale response may be shown during an outage but cannot displace
    // a fresh response. A retained reading newer than both still takes priority.
    const liveCandidates = freshReading ? [freshReading] : observed;
    const selected = newestDisplayable([...liveCandidates, ...lastKnownGood.values()]);
    if (!selected) {
      return {
        ...unavailableWater(preferredSource, lastSuccessfulAt),
        retryAt: getRetryAt(),
      };
    }

    const { measurement } = selected;
    const measuredAt = measuredTime(selected);
    const freshUntil = measuredAt + freshMs;
    const local = isBangBuaStation(measurement);
    const previous = local && selected === freshReading && now() < freshUntil
      ? await previousBand(measurement, measuredAt) : undefined;
    const reading = applyBangBuaPolicy(measurement, previous);
    const currentTime = now();
    const fresh = selected === freshReading && currentTime < freshUntil;
    if (fresh && local && (!lastBand || measuredAt >= lastBand.at)) {
      lastBand = { at: measuredAt, band: reading.waterStatus, previous };
    }
    const dataStatus = fresh ? "fresh" : "stale";
    const failover = measurement.source !== preferredSource;
    if (failover) {
      log?.({ event: "failover", provider: measurement.source, from: preferredSource, result: dataStatus });
    }

    return {
      value: {
        ...reading,
        preferredSource,
        failover,
        lastSuccessfulAt,
        ageSeconds: Math.floor((currentTime - measuredAt) / 1000),
        freshUntil: iso(freshUntil),
        expiresAt: iso(measuredAt + displayMs),
        waterStatus: fresh ? (local ? reading.waterStatus : waterStatus(reading)) : "unknown",
        dataStatus,
        isStale: !fresh,
      },
      cacheUntil: fresh && selected.cacheAllowed ? Math.min(freshUntil, selected.cacheUntil ?? 0) : 0,
    };
  }

  function getWaterResult() {
    return cache.singleFlight("water:selection", selectWater);
  }

  function getRetryAt() {
    const currentTime = now();
    let earliest = 0;
    for (const source of sources) {
      const deadline = providerHealth.get(source)?.cooldownUntil ?? 0;
      if (deadline <= currentTime) return 0;
      if (earliest === 0 || deadline < earliest) earliest = deadline;
    }
    return earliest;
  }

  function getStatus() {
    const currentTime = now();
    const statuses = {};
    for (const source of sources) {
      const health = providerHealth.get(source);
      let state = "idle";
      if (health?.cooldownUntil > currentTime) {
        state = "cooldown";
      } else if (health?.state === "healthy") {
        state = "healthy";
      }
      statuses[source] = { state };
    }
    return statuses;
  }

  return { getWaterResult, getStatus };
}
