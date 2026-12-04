export const APP_NAME = "Civil - EmerFlood";
export const POPNIX_URL = "https://flood.pop.in.th";
export const REFRESH_MS = 60_000;
export const CAMPUS = { name: "มหาวิทยาลัยศรีปทุม วิทยาเขตบางเขน", lat: 13.85528, lng: 100.58528 };
export const MONITORING = {
  primaryStationId: 22,
  stationIds: [22],
  canalNames: ["คลองบางบัว"],
  comparisonMinutes: 60,
  canalStaleMinutes: 45,
  rainStaleMinutes: 60,
  nearbyRainCount: 8,
};
export const HISTORY_RANGES = [
  { hours: 24, label: "24 ชั่วโมง" },
  { hours: 72, label: "72 ชั่วโมง" },
  { hours: 168, label: "7 วัน" },
  { hours: 720, label: "30 วัน" },
];
export const MAP_TILE_URL = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
export const WINDY_ENABLED = import.meta.env?.VITE_ENABLE_WINDY !== "false";
