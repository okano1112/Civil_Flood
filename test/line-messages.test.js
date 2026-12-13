import assert from "node:assert/strict";
import test from "node:test";
import { formatAlertReason, formatDailyReport } from "../server/alerts/messages.js";

const at = Date.parse("2026-12-10T00:10:00Z");
const water = {
  waterLevel: 0, unit: "m", verticalDatum: "MSL", measuredAt: "2026-12-10T00:00:00Z",
  freshUntil: "2026-12-10T00:20:00Z", waterStatus: "normal", dataStatus: "fresh",
  warningLevel: 0.8, criticalLevel: 1, source: "popnix",
};

test("daily report shows actual zero, Bangkok's date, thresholds and forecast attribution", () => {
  const message = formatDailyReport({
    water, forecast: { date: "2026-12-10", probabilityPercent: 0, precipitationMm: 0 }, at,
  });
  assert.match(message, /^BimClub · รายงานประจำวัน\n/);
  assert.match(message, /10 ธันวาคม 2569/);
  assert.match(message, /ระดับน้ำล่าสุด: 0.00 ม.รทก./);
  assert.match(message, /เฝ้าระวัง 0.80 ม.รทก. · วิกฤต 1.00 ม.รทก./);
  assert.match(message, /ระดับน้ำที่วัดได้ยังต่ำกว่าเกณฑ์เฝ้าระวัง/);
  assert.match(message, /โอกาสฝนสูงสุดรายชั่วโมง 0% · ฝนสะสมที่คาด 0 มม./);
  assert.match(message, /POPNIX Flood/);
  assert.match(message, /Open-Meteo/);
});

test("daily report distinguishes stale or missing water from normal and rejects yesterday's forecast", () => {
  const overdue = { ...water, waterLevel: 1.2, waterStatus: "critical", freshUntil: "2026-12-10T00:10:00Z" };
  const message = formatDailyReport({
    water: overdue, forecast: { date: "2026-12-09", probabilityPercent: 0, precipitationMm: 0 }, at,
  });
  assert.match(message, /ข้อมูลเก่า/);
  assert.match(message, /ยังประเมินไม่ได้/);
  assert.match(message, /ยังไม่มีข้อมูลสำหรับวันนี้/);
  assert.doesNotMatch(message, /Open-Meteo/);
  assert.match(formatDailyReport({ water: null, at }), /ระดับน้ำล่าสุด: ไม่มีข้อมูลที่ใช้ได้/);
  assert.match(formatDailyReport({ water: { ...water, waterStatus: "critical", waterLevel: 1.2 }, at }),
    /สูง ระดับน้ำถึงเกณฑ์วิกฤตของ BimClub/);
});

test("alert reasons distinguish touching, passing, keeping and leaving a threshold", () => {
  const event = { thresholdLevel: 0.8, verticalDatum: "MSL", kind: "warning" };
  assert.match(formatAlertReason({ ...event, waterLevel: 0.8 }), /แตะเกณฑ์เฝ้าระวัง 0.80 ม.รทก./);
  assert.match(formatAlertReason({ ...event, waterLevel: 0.9 }), /สูงกว่าเกณฑ์เฝ้าระวัง 0.80 ม.รทก. อยู่ 0.10 ม./);
  assert.match(formatAlertReason({ ...event, waterLevel: 0.79 }), /คงสถานะจากการวัดก่อนหน้า/);
  assert.match(formatAlertReason({ ...event, kind: "critical", thresholdLevel: 1, waterLevel: 1.1 }), /เกณฑ์วิกฤต 1.00/);
  assert.match(formatAlertReason({ ...event, kind: "recovery", waterLevel: 0.7 }), /ลดต่ำกว่าเกณฑ์เฝ้าระวัง/);
  assert.equal(formatAlertReason({ ...event, thresholdLevel: null, waterLevel: 0.9 }), "");
});
