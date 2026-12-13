import { CAMPUS } from "../../src/config.js";
import { fetchProviderJson } from "./http.js";

const FORECAST_URL = "https://api.open-meteo.com/v1/forecast";
const BANGKOK_OFFSET_MS = 7 * 60 * 60_000;
const BANGKOK_OFFSET_SECONDS = BANGKOK_OFFSET_MS / 1000;
const MAX_FORECAST_BYTES = 16 * 1024;
const FORECAST_TIMEOUT_MS = 3000;

function firstDailyNumber(values, maximum = Infinity) {
  if (!Array.isArray(values) || values.length !== 1) return null;
  const [value] = values;
  return Number.isFinite(value) && value >= 0 && value <= maximum ? value : null;
}

export function createRainForecast({ request = fetch, now = Date.now } = {}) {
  const url = new URL(FORECAST_URL);
  url.search = new URLSearchParams({
    latitude: String(CAMPUS.lat),
    longitude: String(CAMPUS.lng),
    daily: "precipitation_probability_max,precipitation_sum",
    precipitation_unit: "mm",
    timezone: "Asia/Bangkok",
    forecast_days: "1",
  }).toString();

  return async function getForecast(day) {
    const bangkokToday = new Date(now() + BANGKOK_OFFSET_MS).toISOString().slice(0, 10);
    if (day !== bangkokToday) return null;

    const { payload } = await fetchProviderJson(url, {
      request, now, provider: "open-meteo", maxBytes: MAX_FORECAST_BYTES, timeoutMs: FORECAST_TIMEOUT_MS,
    });
    if (payload?.utc_offset_seconds !== undefined && payload.utc_offset_seconds !== BANGKOK_OFFSET_SECONDS) return null;
    const daily = payload?.daily;
    if (!Array.isArray(daily?.time) || daily.time.length !== 1 || daily.time[0] !== day) return null;

    const units = payload.daily_units;
    const probabilityPercent = !units || units.precipitation_probability_max === "%"
      ? firstDailyNumber(daily.precipitation_probability_max, 100) : null;
    const precipitationMm = !units || units.precipitation_sum === "mm"
      ? firstDailyNumber(daily.precipitation_sum) : null;
    if (probabilityPercent === null && precipitationMm === null) return null;

    return { date: day, probabilityPercent, precipitationMm };
  };
}
