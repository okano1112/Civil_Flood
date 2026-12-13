import { ProviderError } from "../providers/http.js";

export function observationNumber(value) {
  if (typeof value === "string" && /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(value.trim())) value = Number(value);
  return Number.isFinite(value) && value !== -99 ? value : null;
}

// POPNIX uses Bangkok local time. Microsoft Date represents epoch milliseconds,
// including when the serializer appends an offset.
export function parseObservationTime(value) {
  if (typeof value !== "string") return null;
  const microsoft = /^\/Date\((-?\d+)(?:[+-]\d{4})?\)\/$/.exec(value);
  if (microsoft) {
    const timestamp = Number(microsoft[1]);
    if (!Number.isFinite(timestamp) || Math.abs(timestamp) > 8.64e15) return null;
    return new Date(timestamp).toISOString();
  }

  const local = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}:\d{2})$/.exec(value);
  const iso = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2}:\d{2})(\.\d{1,3})?(Z|[+-]\d{2}:\d{2})$/.exec(value);
  const parts = local ?? iso;
  if (!parts) return null;

  const [, date, time] = parts;
  const calendarTime = date + "T" + time;
  const calendar = new Date(calendarTime + "Z");
  // Date can silently roll an invalid calendar day into the next month.
  if (!Number.isFinite(calendar.getTime()) || calendar.toISOString().slice(0, 19) !== calendarTime) return null;

  const timestamp = Date.parse(local ? calendarTime + "+07:00" : value);
  return Number.isFinite(timestamp) ? new Date(timestamp).toISOString() : null;
}

export function validateWater(result, now, stationId, providerId) {
  const measurement = result?.measurement;
  if (!measurement || measurement.stationId !== stationId) throw new ProviderError("invalid_station");
  if (!Number.isFinite(measurement.waterLevel) || measurement.waterLevel === -99 || measurement.unit !== "m") {
    throw new ProviderError("invalid_measurement");
  }
  const measuredAt = parseObservationTime(measurement.measuredAt);
  const fetchedAt = parseObservationTime(measurement.fetchedAt);
  const measuredTime = Date.parse(measuredAt);
  const fetchedTime = Date.parse(fetchedAt);
  if (!measuredAt || !fetchedAt || measuredTime > now || fetchedTime > now || measuredTime > fetchedTime) {
    throw new ProviderError("invalid_timestamp");
  }
  return { ...measurement, source: providerId, measuredAt, fetchedAt };
}

export function waterStatus({ waterLevel, watchLevel, warningLevel, criticalLevel, verticalDatum }) {
  const warningKnown = Number.isFinite(warningLevel);
  const criticalKnown = Number.isFinite(criticalLevel);
  if (!verticalDatum || (warningKnown && criticalKnown && warningLevel > criticalLevel)) return "unknown";
  if (criticalKnown && waterLevel >= criticalLevel) return "critical";
  if (warningKnown && waterLevel >= warningLevel) return "warning";
  if (Number.isFinite(watchLevel) && (!warningKnown || watchLevel < warningLevel) && waterLevel >= watchLevel) return "watch";
  return warningKnown ? "normal" : "unknown";
}
