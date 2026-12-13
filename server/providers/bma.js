import { MONITORING } from "../../src/config.js";
import { fetchProviderJson, ProviderError } from "./http.js";
import { observationNumber, parseObservationTime } from "../services/validation.js";

export const BMA_WATER_URL = "https://weather.bangkok.go.th/Klongmap/GetDataForUpdate";
export const BMA_STATION_CODE = "WL.BBU.01";
const BMA_STATION_ID = String(MONITORING.primaryStationId);

export function createBmaProvider({ request = fetch, now = Date.now, log } = {}) {
  let lastCheck = null;
  async function fetchLatest() {
    try {
      // KlongMap uses this argument-free GET. The live response is about 2 MB.
      const entry = await fetchProviderJson(BMA_WATER_URL, {
        request, now, log, provider: "bma", timeoutMs: 7000, maxBytes: 4 * 1024 * 1024,
      });
      const { payload, ...metadata } = entry;
      if (!Array.isArray(payload?.waterStation)) throw new ProviderError("invalid_structure");
      const stations = payload.waterStation.filter((row) => row?.water_station_info?.water_code === BMA_STATION_CODE);
      if (stations.length !== 1) throw new ProviderError(stations.length ? "duplicate_station" : "missing_station");
      const row = stations[0];
      const { water_station_info: info, water_level_last: latest } = row;
      const stationName = typeof info.water_name === "string" ? info.water_name.trim() : "";
      if (String(info.water_id) !== BMA_STATION_ID || !stationName) throw new ProviderError("invalid_station");
      if (!latest || String(latest.water_id) !== BMA_STATION_ID) throw new ProviderError("missing_measurement");
      const latitude = observationNumber(info.latitude);
      const longitude = observationNumber(info.longitude);
      const coordinatesValid = latitude !== null && longitude !== null && Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180;
      const connection = observationNumber(row.water_status_connection);
      lastCheck = { state: "healthy", checkedAt: new Date(entry.receivedAt).toISOString() };
      return {
        ...metadata,
        upstreamStale: entry.upstreamStale || connection === 0,
        measurement: {
          stationId: BMA_STATION_ID, providerStationId: BMA_STATION_CODE, stationName,
          latitude: coordinatesValid ? latitude : null, longitude: coordinatesValid ? longitude : null,
          waterLevel: observationNumber(latest.wl_in),
          warningLevel: observationNumber(info.warning), criticalLevel: observationNumber(info.critical),
          leftBankLevel: observationNumber(info.left_bank), rightBankLevel: observationNumber(info.right_bank),
          bankLevel: null, bedLevel: observationNumber(info.bed_bank), unit: "m", verticalDatum: "MSL",
          measuredAt: parseObservationTime(latest.site_timestamp),
          fetchedAt: new Date(entry.receivedAt).toISOString(),
          measurementChannel: "inside",
          online: connection === 1 ? true : connection === 0 ? false : null, trend: null, delta: null,
        },
      };
    } catch (error) {
      lastCheck = { state: "failed", checkedAt: new Date(now()).toISOString(), reason: error.reason ?? "upstream_failure" };
      throw error;
    }
  }

  return { id: "bma", fetchLatest, getProviderStatus: () => lastCheck ?? { state: "idle" } };
}
