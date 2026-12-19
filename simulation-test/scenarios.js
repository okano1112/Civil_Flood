import { CRITICAL_CM, WARNING_CM } from "../src/lib/bangBua.js";

const normal = (CRITICAL_CM - 30) / 100;
const warning = WARNING_CM / 100;

export const TEST_SEQUENCE = [
  { id: "normal", label: "ระดับน้ำปกติ", waterLevel: normal, campusDepthCm: 0 },
  { id: "warning", label: "ถึงเกณฑ์เตือน", waterLevel: warning, campusDepthCm: 0 },
  { id: "overflow", label: "น้ำล้นขอบคลอง", waterLevel: (CRITICAL_CM + 15) / 100, campusDepthCm: 0 },
  { id: "flood", label: "มีน้ำขังที่จุดวัด SPU", waterLevel: (CRITICAL_CM + 25) / 100, campusDepthCm: 30 },
  { id: "recovery", label: "น้ำลดกลับสู่ปกติ", waterLevel: normal, campusDepthCm: 0 },
];

export const TEST_SCENARIOS = [
  ...TEST_SEQUENCE,
  { id: "daily", label: "รายงานประจำวัน", waterLevel: normal, campusDepthCm: 0 },
  { id: "api-error", label: "API ข้อมูลน้ำขัดข้อง", waterLevel: null, campusDepthCm: null },
  { id: "line-error", label: "LINE ขัดข้อง", waterLevel: warning, campusDepthCm: 0, lineResponseStatus: 500 },
];
