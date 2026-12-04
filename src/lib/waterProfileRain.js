import { MONITORING } from "../config.js";
import { distanceKm, isNumber, isOld } from "./format.js";

const RAIN_GAUGE_RADIUS_KM = 3;

function hasCoordinates(point) {
  return isNumber(point?.lat) && Math.abs(point.lat) <= 90
    && isNumber(point?.lng) && Math.abs(point.lng) <= 180;
}

export function getProfileRain(query, location, now = Date.now()) {
  if (!hasCoordinates(location)) return { kind: "unavailable", station: null };
  if (query?.isPending) return { kind: "loading", station: null };

  const record = query?.data;
  const stations = record?.value?.stations;
  if (query?.isError || record?.restored || !Array.isArray(stations)
    || isOld(record, null, MONITORING.rainStaleMinutes, now)) {
    return { kind: "unavailable", station: null };
  }

  const oldest = now - MONITORING.rainStaleMinutes * 60_000;
  let nearest = null;

  for (const station of stations) {
    if (!hasCoordinates(station) || station.online !== true || !isNumber(station.hour1) || station.hour1 < 0
      || !isNumber(station.measuredAt) || station.measuredAt < oldest || station.measuredAt > now) continue;

    const distance = distanceKm(location, station);
    if (distance > RAIN_GAUGE_RADIUS_KM) continue;

    const isCloser = !nearest || distance < nearest.distance;
    const isNewerAtSameDistance = distance === nearest?.distance && station.measuredAt > nearest.measuredAt;
    if (isCloser || isNewerAtSameDistance) {
      const { name, agency, measuredAt, hour1 } = station;
      nearest = { name, agency, measuredAt, distance, hour1 };
    }
  }

  if (!nearest) return { kind: "unavailable", station: null };
  return { kind: nearest.hour1 > 0 ? "wet" : "dry", station: nearest };
}
