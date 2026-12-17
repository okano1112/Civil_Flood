import { CAMPUS, MONITORING } from "../config.js";
import { formatNumber, isNumber } from "../lib/format.js";

function hasPosition(point) {
  return isNumber(point?.lat) && Math.abs(point.lat) <= 90 && isNumber(point.lng) && Math.abs(point.lng) <= 180;
}

// Map queries have their own cache and timestamps. Never patch their station
// objects or allow a stale/failed query to hide the separate debug reading.
export function debugMapLayer(layer, stations, debug) {
  const original = { stations, sample: null };
  if (!debug) return original;
  if (layer === "roads") {
    if (!isNumber(debug.roadDepthMm)) return original;
    return {
      stations,
      sample: {
        ...CAMPUS, name: "ถนนพหลโยธินหน้า SPU",
        label: `${formatNumber(debug.roadDepthMm / 10, 1)} ซม.`,
      },
    };
  }

  const reading = debug.snapshot?.[layer];
  if (!reading?.simulated || !isNumber(reading.waterLevel)) return original;
  const canal = layer === "water";
  const matches = canal
    ? (station) => station.id === MONITORING.primaryStationId
    : (station) => station.code === MONITORING.riverStation.code && station.river === MONITORING.riverStation.river;
  if (!matches(reading)) return original;
  const position = [reading, stations.find(matches), canal && MONITORING.primaryStationLocation].find(hasPosition);
  const sample = {
    ...reading,
    lat: position?.lat,
    lng: position?.lng,
    name: reading.name || (canal ? "คลองบางบัว" : MONITORING.riverStation.name),
    label: `${formatNumber(reading.waterLevel)} ม.รทก.`,
  };
  return { stations: stations.filter((station) => !matches(station)), sample };
}
