import { CAMPUS, MONITORING } from "../config.js";
import { dashboardStatus, nearbyRainfall } from "../data/dashboard.js";
import { bangBuaBand, WARNING_CM, CRITICAL_CM, RELEASE_CM } from "../lib/bangBua.js";
import { LEVEL_RANGE } from "./campusFlood.js";
import { canalRoute } from "./canalRoute.js";

export const sensors = {
  water: { name: "คลองบางบัว", ...LEVEL_RANGE, unit: "ม.รทก.", digits: 2 },
  river: { name: "แม่น้ำเจ้าพระยา", min: -10, max: 10, unit: "ม.รทก.", digits: 2 },
  canalRain: { name: "ฝน 5 นาที · คลอง", min: 0, max: 1000, unit: "มม.", digits: 1 },
  riverRain: { name: "ฝน 5 นาที · แม่น้ำ", min: 0, max: 1000, unit: "มม.", digits: 1 },
  hour1: { name: "ฝน 1 ชม. · SPU", min: 0, max: 10000, unit: "มม.", digits: 1 },
  hour3: { name: "ฝน 3 ชม. · SPU", min: 0, max: 10000, unit: "มม.", digits: 1 },
  hour24: { name: "ฝน 24 ชม. · SPU", min: 0, max: 10000, unit: "มม.", digits: 1 },
};

export function parseReading(key, text) {
  const { min, max, digits } = sensors[key];
  if (typeof text !== "string" || !/^-?(?:\d+\.?\d*|\.\d+)$/.test(text)
    || (text.split(".")[1]?.length ?? 0) > digits) return null;
  const value = Number(text);
  return value >= min && value <= max ? value : null;
}

const usable = station => station?.unit === "m" && station.verticalDatum === "MSL";
const testSource = (at) => ({
  source: "simulation", simulated: true, dataStatus: "fresh", online: true, failover: false,
  measuredAt: at, lastSuccessfulAt: at, fetchedAt: at,
});

// This projection never takes a dashboard snapshot, provider metadata or a
// real sensor reading. Unedited fields have explicit demonstration defaults.
export function simulationSnapshot(input, samples, startedAt) {
  const point = (at, level, bank) => ({
    ...testSource(at), unit: "m", verticalDatum: "MSL", waterLevel: level,
    bank, bankLevel: bank, bankLabel: "ตลิ่ง",
  });
  const water = {
    ...point(samples.water?.at ?? startedAt, input.waterCm / 100, input.bankCm / 100),
    id: MONITORING.primaryStationId, name: "คลองบางบัว", ...MONITORING.primaryStationLocation,
    warningLevel: WARNING_CM / 100, criticalLevel: CRITICAL_CM / 100, criticalReleaseLevel: RELEASE_CM / 100,
    warning: WARNING_CM / 100, critical: CRITICAL_CM / 100, bed: -1.60, bedLevel: -1.60,
    waterStatus: bangBuaBand(input.waterCm, samples.water?.band),
  };
  const river = {
    ...point(samples.river?.at ?? startedAt, samples.river?.value ?? 1.5, samples.river?.bank ?? 2.8),
    ...MONITORING.riverStation,
  };
  const rainfall = [{
    ...CAMPUS, ...testSource(samples.rainfall?.at ?? startedAt),
    hour1: 0, hour3: 0, hour24: 0, ...samples.rainfall?.values,
    name: "จุดทดสอบ SPU", agency: "ค่าทดสอบ", code: "simulation:spu",
  }];
  return {
    water, river, rainfall, status: dashboardStatus(water, river, rainfall),
    lastWaterUpdate: water.measuredAt, lastRainUpdate: rainfall[0].measuredAt, rainfallSource: "simulation",
  };
}

export function siteRain(snapshot, key = "hour1") {
  const nearby = nearbyRainfall(snapshot?.rainfall, CAMPUS);
  return nearby.find(s => s.dataStatus === "fresh" && s.online !== false && Number.isFinite(s[key]));
}

export function roadResult(input) {
  const route = canalRoute(input);
  const gates = route.gates.filter(g => g.enabled && route.targetMm > g.thresholdMm).map(g => g.code);
  return { depth: route.targetMm, direct: route.direct, capped: route.capped, gates };
}

export function riverReference(river) {
  // The fallback is a presentation example, never a river-to-campus link.
  return usable(river) && Number.isFinite(river.bank) && Math.abs(river.bank) <= 10 ? river.bank : 2.8;
}
