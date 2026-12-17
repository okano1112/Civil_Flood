import { CAMPUS, MONITORING } from "../config.js";
import { dashboardStatus, nearbyRainfall } from "../data/dashboard.js";
import { waterStatus } from "../lib/waterStatus.js";
import { LEVEL_RANGE } from "./campusFlood.js";
import { FRONT_GATE } from "./campusSurvey.js";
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

function testWater(station, waterLevel, bank, at, river) {
  // Retain only metadata and compatible reference levels. Delta, trend and
  // provider freshness belong to the original observation, not the test.
  const reference = usable(station) ? station : null;
  const position = Number.isFinite(station?.lat) && Number.isFinite(station?.lng) ? station
    : river ? null : MONITORING.primaryStationLocation;
  const base = {
    ...testSource(at), name: station?.name || (river ? MONITORING.riverStation.name : "คลองบางบัว"),
    lat: position?.lat ?? null, lng: position?.lng ?? null,
    unit: "m", verticalDatum: "MSL", waterLevel, bank, bankLevel: bank, bankLabel: "ตลิ่ง",
  };
  if (river) return { ...base, ...MONITORING.riverStation };
  const canal = {
    ...base, id: MONITORING.primaryStationId,
    watchLevel: reference?.watchLevel, warningLevel: reference?.warningLevel, criticalLevel: reference?.criticalLevel,
    warning: reference?.warningLevel, critical: reference?.criticalLevel, bed: reference?.bed, bedLevel: reference?.bed,
  };
  return { ...canal, waterStatus: waterStatus(canal) };
}

// Never publish this projection to the query cache, service APIs or storage.
export function debugSnapshot(live, input, samples, startedAt) {
  const water = input.source === "station" ? live.water
    : testWater(samples.water ? samples.water.reference : live?.water, input.waterCm / 100, input.bankCm / 100,
      samples.water?.at ?? startedAt, false);
  const river = samples.river
    ? testWater(live?.river, samples.river.value, samples.river.bank, samples.river.at, true)
    : live?.river;
  const actualRain = live?.rainfall ?? [];
  const rainfall = samples.rainfall ? [{
    ...CAMPUS, ...testSource(samples.rainfall.at), ...samples.rainfall.values,
    name: "จุดทดสอบ SPU", agency: "ค่าทดสอบ", code: "simulation:spu",
  }, ...actualRain] : actualRain;
  return {
    ...live, water, river, rainfall, status: dashboardStatus(water, river, rainfall),
    lastWaterUpdate: water?.simulated ? water.measuredAt : live?.lastWaterUpdate,
  };
}

export function siteRain(snapshot, key = "hour1") {
  const nearby = nearbyRainfall(snapshot?.rainfall, CAMPUS);
  return nearby.find(s => s.dataStatus === "fresh" && s.online !== false && Number.isFinite(s[key]));
}

export function roadResult(input) {
  const route = canalRoute(input);
  const surface = FRONT_GATE.roadMm + route.targetMm;
  const gates = [surface > route.crestMm && "A", surface > route.exitCrestMm && "B"].filter(Boolean);
  return { depth: route.targetMm, direct: route.direct, capped: route.capped, gates };
}

export function riverReference(river) {
  // The fallback is a presentation example, never a river-to-campus link.
  return usable(river) && Number.isFinite(river.bank) && Math.abs(river.bank) <= 10 ? river.bank : 2.8;
}
