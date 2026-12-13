export const APP_NAME = "BimClub";
export const REFRESH_MS = 60_000;
export const MONITORING_POLL_MS = 120_000;
export const CAMPUS = { name: "มหาวิทยาลัยศรีปทุม วิทยาเขตบางเขน", lat: 13.85528, lng: 100.58528 };
export const MONITORING = {
  primaryStationId: 22,
  stationIds: [22],
  canalNames: ["คลองบางบัว"],
  riverStation: { code: "bma:76", river: "แม่น้ำเจ้าพระยา", name: "สถานีปากคลองตลาด" },
  comparisonMinutes: 60,
  canalStaleMinutes: 20,
  riverStaleMinutes: 60,
  rainStaleMinutes: 60,
  nearbyRainCount: 8,
};
export const HISTORY_RANGES = [
  { hours: 24, label: "24 ชั่วโมง" },
  { hours: 72, label: "72 ชั่วโมง" },
  { hours: 168, label: "7 วัน" },
  { hours: 720, label: "30 วัน" },
];
export const WINDY_ENABLED = import.meta.env?.VITE_ENABLE_WINDY !== "false";
