import { useMemo } from "react";
import { skipToken, useQuery } from "@tanstack/react-query";
import { MONITORING, MONITORING_POLL_MS } from "../config.js";
import { distanceKm, isNumber, timestampMs } from "../lib/format.js";
import { useSceneClock } from "../lib/useSceneClock.js";
import { getCanalBank } from "../lib/waterProfile.js";
import { useDebug } from "../simulation/DebugContext.js";
import { retryAfterMs } from "./http.js";

class MonitoringError extends Error {
  constructor(message, status, retryAt = 0) {
    super(message);
    this.status = status;
    this.retryAt = retryAt;
  }
}

async function fetchMonitoring(path, signal) {
  const timeout = AbortSignal.timeout(15_000);
  const requestSignal = signal ? AbortSignal.any([signal, timeout]) : timeout;
  try {
    const response = await fetch(path, { signal: requestSignal, credentials: "same-origin" });
    if (!response.ok) {
      const now = Date.now();
      let delay = retryAfterMs(response.headers.get("Retry-After"), now);
      if (response.status === 429) delay = Math.max(MONITORING_POLL_MS, delay);
      const retryAt = delay > 0 ? now + delay : 0;
      throw new MonitoringError("บริการข้อมูลตรวจวัดยังไม่พร้อม กรุณาลองใหม่", response.status, retryAt);
    }
    if (!response.headers.get("Content-Type")?.toLowerCase().includes("application/json")) {
      throw new MonitoringError("รูปแบบคำตอบจากบริการข้อมูลตรวจวัดไม่ถูกต้อง", 422);
    }
    return await response.json();
  } catch (error) {
    if (signal?.aborted || error instanceof MonitoringError) throw error;
    if (timeout.aborted) throw new MonitoringError("ใช้เวลาโหลดข้อมูลตรวจวัดนานเกินกำหนด", 408);
    if (error instanceof SyntaxError) throw new MonitoringError("อ่านข้อมูลตรวจวัดไม่สำเร็จ", 422);
    throw new MonitoringError("เชื่อมต่อบริการข้อมูลตรวจวัดไม่สำเร็จ", 0);
  }
}

function shouldRetryMonitoring(failureCount, error) {
  const temporaryFailure = error.status === 0 || error.status === 408 || error.status >= 500;
  return failureCount < 1 && temporaryFailure && error.retryAt <= Date.now();
}

const monitoringQueryOptions = {
  networkMode: "always",
  staleTime: MONITORING_POLL_MS,
  refetchOnWindowFocus: false,
  refetchIntervalInBackground: false,
  retry: shouldRetryMonitoring,
  retryDelay: 5_000,
};

export function dashboardQueryOptions() {
  return {
    ...monitoringQueryOptions,
    queryKey: ["monitoring", "dashboard"],
    queryFn: async ({ signal }) => {
      const snapshot = await fetchMonitoring("/api/dashboard", signal);
      if (!snapshot?.water || !Array.isArray(snapshot.river?.stations) || !Array.isArray(snapshot.rainfall?.stations)) {
        throw new MonitoringError("ข้อมูลภาพรวมไม่ครบตามรูปแบบที่กำหนด", 422);
      }
      return snapshot;
    },
    refetchInterval: (query) => {
      const errorRetryAt = query.state.error?.retryAt ?? 0;
      const sourceRetryAt = timestampMs(query.state.data?.retryAt) ?? 0;
      const retryAt = Math.max(errorRetryAt, sourceRetryAt);
      return Math.max(MONITORING_POLL_MS, retryAt - Date.now());
    },
  };
}

export function historyQueryOptions(stationId, hours) {
  return {
    ...monitoringQueryOptions,
    queryKey: ["monitoring", "history", String(stationId), hours],
    staleTime: 15 * 60_000,
    queryFn: async ({ signal }) => {
      const params = new URLSearchParams({ stationId, hours });
      const result = await fetchMonitoring("/api/water-level/history?" + params, signal);
      if (result?.stationId !== String(stationId) || result.hours !== hours || !Array.isArray(result.points)) {
        throw new MonitoringError("ข้อมูลย้อนหลังไม่ตรงกับสถานีหรือช่วงเวลาที่เลือก", 422);
      }
      const points = [];
      for (const point of result.points) {
        const at = timestampMs(point.measuredAt);
        if (at === null) continue;
        points.push({ at, waterLevel: point.waterLevel, min: point.min, max: point.max });
      }
      return { ...result, points };
    },
  };
}

export function liveStatus(reading, now, requestFailed = false) {
  const measuredAt = timestampMs(reading?.measuredAt);
  const freshUntil = timestampMs(reading?.freshUntil);
  const expiresAt = timestampMs(reading?.expiresAt);
  if (reading?.dataStatus === "unavailable" || measuredAt === null || freshUntil === null
    || expiresAt === null || now >= expiresAt) return "unavailable";
  if (reading.dataStatus !== "fresh" || requestFailed || now >= freshUntil) return "stale";
  return "fresh";
}

function displayReading(reading, now, requestFailed) {
  return {
    ...reading,
    measuredAt: timestampMs(reading.measuredAt),
    fetchedAt: timestampMs(reading.fetchedAt),
    lastSuccessfulAt: timestampMs(reading.lastSuccessfulAt),
    dataStatus: liveStatus(reading, now, requestFailed),
  };
}

function toCanalStation(reading, now, requestFailed) {
  const observation = displayReading(reading, now, requestFailed);
  if (observation.dataStatus === "unavailable" || !isNumber(observation.waterLevel)) return null;

  const { bank, bankLabel } = getCanalBank(reading);
  const hasDatum = Boolean(reading.verticalDatum);
  return {
    ...observation,
    id: MONITORING.primaryStationId,
    name: reading.stationName,
    lat: reading.latitude,
    lng: reading.longitude,
    bank: hasDatum ? bank : null,
    bankLabel,
    warning: hasDatum ? reading.warningLevel : null,
    critical: hasDatum ? reading.criticalLevel : null,
    bed: hasDatum ? reading.bedLevel : null,
  };
}

function displayRiverStation(river, now, requestFailed) {
  for (const reading of river.stations) {
    if (reading.code !== river.selectedStationCode) continue;
    const station = displayReading(reading, now, requestFailed);
    if (station.dataStatus === "unavailable" || !isNumber(station.waterLevel)) continue;
    return {
      ...station,
      bankLevel: reading.bank,
      bank: reading.verticalDatum ? reading.bank : null,
      source: river.source,
      fetchedAt: timestampMs(river.fetchedAt),
    };
  }
  return undefined;
}

function displayRainfall(stations, now, requestFailed) {
  const rainfall = [];
  for (const reading of stations) {
    const station = displayReading(reading, now, requestFailed);
    if (station.dataStatus === "unavailable") {
      station.hour1 = null;
      station.hour3 = null;
      station.hour24 = null;
    }
    rainfall.push(station);
  }
  return rainfall;
}

export function dashboardStatus(water, river, rainfall) {
  const hasFreshRain = rainfall.some((station) => station.dataStatus === "fresh");
  if (water?.dataStatus === "fresh" && river?.dataStatus === "fresh" && hasFreshRain) return "fresh";

  const hasStaleRain = rainfall.some((station) => station.dataStatus === "stale");
  if (water || river || hasFreshRain || hasStaleRain) return "partial";
  return "unavailable";
}

export function displayDashboard(snapshot, now, requestFailed = false) {
  if (!snapshot) return null;
  const water = toCanalStation(snapshot.water, now, requestFailed);
  const river = displayRiverStation(snapshot.river, now, requestFailed);
  const rainfall = displayRainfall(snapshot.rainfall.stations, now, requestFailed);
  return {
    water,
    lastWaterUpdate: timestampMs(snapshot.water.lastSuccessfulAt) ?? timestampMs(snapshot.water.fetchedAt),
    river,
    rainfall,
    rainfallSource: snapshot.rainfall.source,
    lastRainUpdate: timestampMs(snapshot.rainfall.fetchedAt),
    status: dashboardStatus(water, river, rainfall),
  };
}

export function nearbyRainfall(stations = [], location, limit = MONITORING.nearbyRainCount) {
  const nearby = [];
  for (const station of stations) {
    if (!isNumber(station.lat) || !isNumber(station.lng)) continue;
    nearby.push({ ...station, distance: distanceKm(location, station) });
  }
  nearby.sort((a, b) => a.distance - b.distance);
  return nearby.slice(0, limit);
}

function displayDeadlines(snapshot) {
  if (!snapshot) return [];
  const readings = [snapshot.water, ...snapshot.river.stations, ...snapshot.rainfall.stations];
  const deadlines = [];
  for (const reading of readings) {
    const freshUntil = timestampMs(reading.freshUntil);
    const expiresAt = timestampMs(reading.expiresAt);
    if (freshUntil !== null) deadlines.push(freshUntil);
    if (expiresAt !== null) deadlines.push(expiresAt);
  }
  return deadlines.sort((a, b) => a - b);
}

export function useDashboard() {
  const debug = useDebug();
  // A disabled live query would still expose public cached observations.
  const query = useQuery(debug ? { queryKey: ["simulation", "dashboard"], queryFn: skipToken } : dashboardQueryOptions());
  const data = debug ? undefined : query.data;
  const deadlines = useMemo(() => displayDeadlines(data), [data]);
  const now = useSceneClock(deadlines);
  const snapshot = useMemo(() => displayDashboard(data, now, query.isError), [data, now, query.isError]);
  return debug ? debug.dashboard : { query, snapshot, now };
}
