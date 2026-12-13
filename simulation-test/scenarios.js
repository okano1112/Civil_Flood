export const TEST_SEQUENCE = [
  { id: "normal", label: "ระดับน้ำปกติ", waterLevel: 0.7, campusDepthCm: 0 },
  { id: "warning", label: "ถึงเกณฑ์เตือน", waterLevel: 0.9, campusDepthCm: 0 },
  { id: "overflow", label: "น้ำล้นขอบคลอง", waterLevel: 1.15, campusDepthCm: 0 },
  { id: "flood", label: "มีน้ำขังที่จุดวัด SPU", waterLevel: 1.25, campusDepthCm: 30 },
  { id: "recovery", label: "น้ำลดกลับสู่ปกติ", waterLevel: 0.7, campusDepthCm: 0 },
];

export const TEST_SCENARIOS = [
  ...TEST_SEQUENCE,
  { id: "daily", label: "รายงานประจำวัน", waterLevel: 0.7, campusDepthCm: 0 },
  { id: "api-error", label: "API ข้อมูลน้ำขัดข้อง", waterLevel: null, campusDepthCm: null },
  { id: "line-error", label: "LINE ขัดข้อง", waterLevel: 0.9, campusDepthCm: 0, lineResponseStatus: 500 },
];
