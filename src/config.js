export const APP_NAME = "BimClub";
export const REFRESH_MS = 60_000;
export const MONITORING_POLL_MS = 120_000;
export const CAMPUS = { name: "มหาวิทยาลัยศรีปทุม วิทยาเขตบางเขน", lat: 13.85528, lng: 100.58528 };
// The sign is anchored to the facade in the 3:1 Bang Bua panorama, on both the web and LINE.
export const BANG_BUA_ART = {
  panorama: "/line/bang-bua.jpg", logo: "/spu-logo.png",
  sign: { left: 0.2, top: 0.125, width: 0.115 },
};
export const MONITORING = {
  primaryStationId: 22,
  primaryStationLocation: { lat: 13.85806, lng: 100.58656 }, // Station 22, docs/data-sources.md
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
export const MODEL_3D_URL = '/models/campus.glb';
