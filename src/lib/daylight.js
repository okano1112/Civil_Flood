import { CAMPUS } from "../config.js";

const MINUTE_MS = 60_000;
const DAY_MS = 24 * 60 * MINUTE_MS;
const RADIANS = Math.PI / 180;
const HORIZON = Math.cos(90.833 * RADIANS);

export function isDaylight(now, position = CAMPUS) {
  const { lat, lng } = Number.isFinite(position?.lat) && Number.isFinite(position?.lng) ? position : CAMPUS;
  const year = new Date(now).getUTCFullYear();
  const yearStart = Date.UTC(year, 0, 1);
  const yearLength = Date.UTC(year + 1, 0, 1) - yearStart;
  const utcMinutes = ((now - yearStart) % DAY_MS) / MINUTE_MS;

  // NOAA's solar position approximation, expressed in UTC throughout.
  // https://gml.noaa.gov/grad/solcalc/solareqns.PDF
  const annualAngle = 2 * Math.PI * (now - yearStart - DAY_MS / 2) / yearLength;
  const equationOfTime = 229.18 * (0.000075 + 0.001868 * Math.cos(annualAngle) - 0.032077 * Math.sin(annualAngle)
    - 0.014615 * Math.cos(2 * annualAngle) - 0.040849 * Math.sin(2 * annualAngle));
  const declination = 0.006918 - 0.399912 * Math.cos(annualAngle) + 0.070257 * Math.sin(annualAngle)
    - 0.006758 * Math.cos(2 * annualAngle) + 0.000907 * Math.sin(2 * annualAngle)
    - 0.002697 * Math.cos(3 * annualAngle) + 0.00148 * Math.sin(3 * annualAngle);
  const solarMinutes = utcMinutes + equationOfTime + 4 * lng;
  const hourAngle = (solarMinutes / 4 - 180) * RADIANS;
  const latitude = lat * RADIANS;
  const zenithCosine = Math.sin(latitude) * Math.sin(declination)
    + Math.cos(latitude) * Math.cos(declination) * Math.cos(hourAngle);

  return zenithCosine >= HORIZON;
}
