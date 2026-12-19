// BimClub's local policy for Bang Bua, centimetres above mean sea level.
// Keep the provider's reference levels separately for comparison.
export const WARNING_CM = 70;
export const CRITICAL_CM = 80;
export const RELEASE_CM = 75;

export function bangBuaBand(cm, previous = "normal") {
  if (!Number.isFinite(cm)) return "unknown";
  if (cm >= CRITICAL_CM || (previous === "critical" && cm > RELEASE_CM)) return "critical";
  return cm >= WARNING_CM ? "warning" : "normal";
}

export function isRisingAlert(previous, next) {
  return (previous === "normal" && (next === "warning" || next === "critical"))
    || (previous === "warning" && next === "critical");
}

export function isBangBuaStation(reading) {
  return reading?.stationId === "22" && reading.unit === "m" && reading.verticalDatum === "MSL";
}

export function usesBangBuaPolicy(reading) {
  return isBangBuaStation(reading) && reading.warningLevel === WARNING_CM / 100
    && reading.criticalLevel === CRITICAL_CM / 100;
}

export function applyBangBuaPolicy(reading, previous = "normal") {
  if (!isBangBuaStation(reading)) return reading;
  return {
    ...reading,
    providerWarningLevel: Object.hasOwn(reading, "providerWarningLevel") ? reading.providerWarningLevel : reading.warningLevel,
    providerCriticalLevel: Object.hasOwn(reading, "providerCriticalLevel") ? reading.providerCriticalLevel : reading.criticalLevel,
    warningLevel: WARNING_CM / 100,
    criticalLevel: CRITICAL_CM / 100,
    criticalReleaseLevel: RELEASE_CM / 100,
    previousWaterStatus: previous,
    waterStatus: bangBuaBand(reading.waterLevel * 100, previous),
  };
}
