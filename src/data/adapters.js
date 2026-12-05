import { MONITORING } from "../config.js";

export function numberOrNull(value) {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value !== "string" || !value.trim()) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

export function parseThaiTimestamp(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}:\d{2}$/.test(value)) return null;
  const timestamp = Date.parse(value.replace(" ", "T") + "+07:00");
  return Number.isFinite(timestamp) ? timestamp : null;
}

function requireArray(payload, field) {
  if (!Array.isArray(payload?.[field])) throw new Error("รูปแบบข้อมูล POPNIX ไม่ตรงกับที่คาดไว้");
  return payload[field].filter((item) => item && typeof item === "object" && !Array.isArray(item));
}

function textOrNull(value) {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function booleanOrNull(value) {
  return typeof value === "boolean" ? value : null;
}

function place(item) {
  const lat = numberOrNull(item.lat);
  const lng = numberOrNull(item.lng);
  const hasCoordinates = lat !== null && lng !== null && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;
  return {
    name: textOrNull(item.name),
    lat: hasCoordinates ? lat : null,
    lng: hasCoordinates ? lng : null,
    measuredAt: parseThaiTimestamp(item.measured_at),
    online: booleanOrNull(item.online),
  };
}

function summary(source) {
  return {
    latestAt: parseThaiTimestamp(source?.latest),
    generatedAt: parseThaiTimestamp(source?.generated),
    stale: source?.stale === true,
    scrapeFailing: source?.scrape_failing === true,
  };
}

export function adaptOverview(payload) {
  const stations = requireArray(payload, "stations").map((item) => ({
    ...place(item),
    id: numberOrNull(item.id),
    river: textOrNull(item.river),
    level: textOrNull(item.level),
    waterLevel: numberOrNull(item.wl),
    warning: numberOrNull(item.warn),
    critical: numberOrNull(item.crit),
    bed: numberOrNull(item.bed),
    bank: numberOrNull(item.bank),
    delta: numberOrNull(item.delta),
    trend: textOrNull(item.trend),
  })).filter((station) => station.id !== null && station.name);
  const targets = stations.filter(({ id, river }) =>
    MONITORING.canalNames.includes(river)
    || (river === null && (id === MONITORING.primaryStationId || MONITORING.stationIds.includes(id))),
  );
  targets.sort((a, b) => Number(b.id === MONITORING.primaryStationId) - Number(a.id === MONITORING.primaryStationId));
  return { summary: summary(payload.summary), stations: targets };
}

export function adaptHistory(payload, id, hours) {
  if (numberOrNull(payload?.id) !== id || numberOrNull(payload?.hours) !== hours) {
    throw new Error("ข้อมูลย้อนหลังไม่ตรงกับสถานีหรือช่วงเวลาที่เลือก");
  }
  const points = requireArray(payload, "points").map((item) => ({
    at: parseThaiTimestamp(item.t),
    waterLevel: numberOrNull(item.wl),
    min: numberOrNull(item.mn),
    max: numberOrNull(item.mx),
  })).filter((point) => point.at !== null).sort((a, b) => a.at - b.at);
  return { id, hours, aggregated: hours > 72, points };
}

export function adaptRain(payload) {
  const stations = requireArray(payload, "stations").map((item) => ({
    ...place(item),
    code: textOrNull(item.code),
    agency: textOrNull(item.agency),
    district: textOrNull(item.district),
    hour1: numberOrNull(item.r1h),
    hour3: numberOrNull(item.r3h),
    hour24: numberOrNull(item.r24h),
  })).filter((station) => station.code && station.name);
  return { summary: summary(payload.summary), stations };
}

export function adaptRiver(payload) {
  const stations = requireArray(payload, "stations").map((item) => ({
    ...place(item),
    code: textOrNull(item.code),
    agency: textOrNull(item.agency),
    river: textOrNull(item.river),
    waterLevel: numberOrNull(item.wl),
    bank: numberOrNull(item.bank),
  })).filter((station) => station.code && station.name);
  return { summary: summary(payload.summary), stations };
}

export function selectRiverStation(stations = []) {
  const { code, river } = MONITORING.riverStation;
  return stations.find((station) => station.code === code && station.river === river);
}

export function adaptRoads(payload) {
  const stations = requireArray(payload, "roads").map((item) => ({
    ...place(item),
    code: textOrNull(item.code),
    group: numberOrNull(item.grp),
    level: textOrNull(item.level),
    depth: numberOrNull(item.depth),
  })).filter((station) => station.code && station.name);
  return { summary: summary(payload.summary), stations };
}
