import { buildLineFlex } from "../server/alerts/flex-message.js";
import { bangBuaBand, CRITICAL_CM, RELEASE_CM, WARNING_CM } from "../src/lib/bangBua.js";

// No visitor-provided text, recipients, URLs or Flex JSON cross the delivery
// boundary. Missing readings stay absent, including when zero is a valid input.
const limits = {
  canalCm: [-200, 300], bankCm: [-200, 300], bedCm: [-2000, 300],
  watchCm: [-1000, 1000], warningCm: [-1000, 1000], criticalCm: [-1000, 1000],
  riverCm: [-1000, 1000], riverBankCm: [-1000, 1000], rainTenths: [0, 100000], roadMm: [0, 1000],
};
const fields = Object.keys(limits);
const fixed = (value, factor = 100) => Number.isFinite(value) ? Math.round(value * factor) : null;
const metres = (cm) => cm == null ? undefined : cm / 100;
const level = (cm) => (cm / 100).toFixed(2) + " ม.รทก.";
const canHoldCritical = cm => cm > RELEASE_CM && cm < CRITICAL_CM;

export function encodeDebugSample({ water, river, rain, streetDepthMm }) {
  const canal = water?.unit === "m" && water.verticalDatum === "MSL" && water.dataStatus === "fresh" && water.online !== false ? water : null;
  const riverStation = river?.unit === "m" && river.verticalDatum === "MSL" && river.dataStatus === "fresh" && river.online !== false ? river : null;
  const values = {
    canalCm: fixed(canal?.waterLevel), bankCm: fixed(canal?.bank), bedCm: fixed(canal?.bed),
    watchCm: fixed(canal?.watchLevel), warningCm: fixed(canal?.warningLevel ?? canal?.warning),
    criticalCm: fixed(canal?.criticalLevel ?? canal?.critical),
    riverCm: fixed(riverStation?.waterLevel), riverBankCm: fixed(riverStation?.bank),
    rainTenths: fixed(rain, 10), roadMm: fixed(streetDepthMm, 1),
  };
  // Preserve the original ten fields. Only water in the hysteresis window
  // needs one extra bit to distinguish a falling critical level from a rise.
  const sample = fields.map((key) => values[key]);
  if (canHoldCritical(values.canalCm) && canal.waterStatus === "critical") sample.push(1);
  return sample.join(",");
}

function readSample(sample) {
  if (typeof sample !== "string" || sample.length > 80) return null;
  const values = sample.split(",");
  const held = values.length === fields.length + 1 && values.at(-1) === "1";
  if (held) values.pop();
  if (values.length !== fields.length) return null;
  const result = {};
  for (const [index, key] of fields.entries()) {
    const [min, max] = limits[key];
    const value = values[index];
    if (value === "") continue;
    const n = Number(value);
    if (!Number.isInteger(n) || String(n) !== value || n < min || n > max) return null;
    result[key] = n;
  }
  const { canalCm, riverCm, rainTenths, roadMm, warningCm, criticalCm } = result;
  if ([canalCm, riverCm, rainTenths, roadMm].every((v) => v === undefined) || warningCm > criticalCm) return null;
  if (held && !canHoldCritical(canalCm)) return null;
  return { ...result, held };
}

export function buildDebugCard(sample, publicBaseUrl, previousBand) {
  const data = readSample(sample);
  if (!data) return null;
  const { canalCm, bankCm, bedCm, riverCm, riverBankCm, roadMm, rainTenths } = data;
  // For threshold delivery only the persisted sequence can hold a critical state.
  if (previousBand !== undefined) data.held = canHoldCritical(canalCm) && previousBand === "critical";
  // Older clients transmit station thresholds. Do not let those numbers
  // override the shared Bang Bua policy on a test notification.
  const reading = {
    waterLevel: metres(canalCm), warningLevel: metres(WARNING_CM),
    criticalLevel: metres(CRITICAL_CM), verticalDatum: "MSL",
  };
  const band = canalCm === undefined ? "unknown" : bangBuaBand(canalCm, data.held ? "critical" : "normal");
  const kind = band === "unknown" ? "daily" : band;
  // Use the existing test categories for the audit store. A debug sample can
  // never claim a live station observation or consume its delivery identifier.
  const logScenario = kind === "critical" ? "overflow" : kind === "warning" ? "warning" : "daily";
  const lines = [];
  if (canalCm !== undefined) {
    lines.push("คลองบางบัว " + level(canalCm));
    if (data.held) lines.push("ยังคงสถานะวิกฤตจนกว่าน้ำจะลดถึง " + level(RELEASE_CM));
    if (bankCm !== undefined) {
      const delta = canalCm - bankCm;
      lines.push(delta === 0 ? "เสมอตลิ่ง" : (delta > 0 ? "ล้นตลิ่ง " : "ต่ำกว่าตลิ่ง ") + Math.abs(delta) + " ซม.");
    }
  }
  if (roadMm !== undefined) lines.push("น้ำบนถนนหน้า SPU (สมมติ) " + (roadMm / 10).toFixed(1) + " ซม.");
  if (riverCm !== undefined) {
    lines.push("แม่น้ำเจ้าพระยา " + level(riverCm) + (riverBankCm === undefined ? "" : " · ตลิ่ง " + level(riverBankCm)));
  }
  if (rainTenths !== undefined) lines.push("ฝน 1 ชม. ใกล้ SPU " + (rainTenths / 10).toFixed(1) + " มม.");
  const message = "[ทดสอบจำลอง] BimClub Debug\nสำหรับสาธิตเท่านั้น\n" + lines.join("\n");
  const flexMessage = buildLineFlex({
    ...reading, kind, message, simulation: true, publicBaseUrl,
    alertContext: { bedLevel: metres(bedCm), bankLevel: metres(bankCm) },
  });
  // Never present the generic daily-report heading as a live report.
  if (kind === "daily") flexMessage.contents.header.contents.at(-1).text = "ทดสอบข้อมูลน้ำและฝน";
  // A recipient is not signed in to the private Debug workspace.
  delete flexMessage.contents.footer;
  return { scenario: "debug", logScenario, band, canalCm, label: lines.join(" · "), flexMessage, message };
}
