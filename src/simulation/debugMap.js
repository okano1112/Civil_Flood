import { CAMPUS, MONITORING } from "../config.js";
import { formatNumber, isNumber } from "../lib/format.js";

function hasPosition(point) {
  return isNumber(point?.lat) && Math.abs(point.lat) <= 90 && isNumber(point.lng) && Math.abs(point.lng) <= 180;
}

// A simulation never borrows other stations, levels or coordinates from live data.
export function debugMapLayer(layer, stations, debug) {
  if (!debug) return { stations, sample: null };
  const empty = { stations: [], sample: null };
  if (layer === "roads") {
    if (!isNumber(debug.roadDepthMm)) return empty;
    return {
      stations: [],
      sample: {
        ...CAMPUS, name: "ถนนพหลโยธินหน้า SPU",
        label: `${formatNumber(debug.roadDepthMm / 10, 1)} ซม.`,
      },
    };
  }

  const reading = debug.snapshot?.[layer];
  if (!reading?.simulated || !isNumber(reading.waterLevel)) return empty;
  const canal = layer === "water";
  const matches = canal
    ? (station) => station.id === MONITORING.primaryStationId
    : (station) => station.code === MONITORING.riverStation.code && station.river === MONITORING.riverStation.river;
  if (!matches(reading)) return empty;
  const position = [reading, canal && MONITORING.primaryStationLocation].find(hasPosition);
  const sample = {
    ...reading,
    lat: position?.lat,
    lng: position?.lng,
    name: reading.name || (canal ? "คลองบางบัว" : MONITORING.riverStation.name),
    label: `${formatNumber(reading.waterLevel)} ม.รทก.`,
  };
  return { stations: [], sample };
}
