import { APP_NAME, MONITORING } from "../../src/config.js";

const timeInBangkok = new Intl.DateTimeFormat("th-TH", {
  timeZone: "Asia/Bangkok",
  dateStyle: "short",
  timeStyle: "short",
});
const dateInBangkok = new Intl.DateTimeFormat("th-TH", {
  timeZone: "Asia/Bangkok",
  dateStyle: "long",
});
const alertTimeInBangkok = new Intl.DateTimeFormat("th-TH", {
  timeZone: "Asia/Bangkok", dateStyle: "medium", timeStyle: "short",
});

export function waterSourceCredit(source) {
  if (source === "popnix") return "ข้อมูลโดย POPNIX Flood · https://flood.pop.in.th/";
  if (source === "bma") return "ข้อมูลโดยสำนักการระบายน้ำ กรุงเทพมหานคร · https://weather.bangkok.go.th/water";
  return `ที่มา: ข้อมูลตรวจวัดที่ ${APP_NAME} ใช้ประเมิน`;
}

export function waterUnit(verticalDatum) {
  return verticalDatum === "MSL" ? "ม.รทก." : "ม.";
}

export function formatMetreDistance(difference) {
  const distance = Math.abs(difference).toFixed(2);
  return `${difference !== 0 && distance === "0.00" ? "<0.01" : distance} ม.`;
}

export function formatAlertReason(event) {
  if (!Number.isFinite(event.thresholdLevel) || !Number.isFinite(event.waterLevel)) return "";

  const isCritical = event.kind === "critical";
  const thresholdName = isCritical ? "เกณฑ์วิกฤต" : "เกณฑ์เฝ้าระวัง";
  const reference = `${thresholdName} ${event.thresholdLevel.toFixed(2)} ${waterUnit(event.verticalDatum)}`;
  const difference = event.waterLevel - event.thresholdLevel;
  const distance = formatMetreDistance(difference);
  if (event.kind === "recovery") {
    if (difference >= 0) return "";
    return `เหตุผล: ระดับน้ำลดต่ำกว่า${reference} อยู่ ${distance}`;
  }
  if (event.kind !== "warning" && !isCritical) return "";
  if (difference < 0) {
    return `เหตุผล: ระบบคงสถานะจากการวัดก่อนหน้า ค่าล่าสุดต่ำกว่า${reference} อยู่ ${distance}`;
  }
  if (difference === 0) return `เหตุผล: ระดับน้ำแตะ${reference}`;
  return `เหตุผล: ระดับน้ำสูงกว่า${reference} อยู่ ${distance}`;
}

export function formatAlertTime(measuredAt) {
  return `วัดเมื่อ ${alertTimeInBangkok.format(measuredAt)} น. (เวลาไทย)`;
}

function waterRisk(water, isFresh) {
  if (!isFresh) return "ยังประเมินไม่ได้ เพราะไม่มีค่าระดับน้ำล่าสุดที่สดพอ";
  if (water.waterStatus === "critical") return `สูง ระดับน้ำถึงเกณฑ์วิกฤตของ ${APP_NAME}`;
  if (water.waterStatus === "warning" || water.waterStatus === "watch") {
    return `เฝ้าระวัง ระดับน้ำถึงเกณฑ์เฝ้าระวังของ ${APP_NAME}`;
  }
  if (water.waterStatus === "normal") return "ระดับน้ำที่วัดได้ยังต่ำกว่าเกณฑ์เฝ้าระวัง";
  return "ยังประเมินไม่ได้ เพราะข้อมูลเกณฑ์ไม่ครบ";
}

function rainSummary(forecast, at) {
  const today = new Date(at + 7 * 60 * 60_000).toISOString().slice(0, 10);
  if (forecast?.date !== today) return null;

  const parts = [];
  const probability = forecast.probabilityPercent;
  if (Number.isFinite(probability) && probability >= 0 && probability <= 100) {
    parts.push(`โอกาสฝนสูงสุดรายชั่วโมง ${probability}%`);
  }
  const total = forecast.precipitationMm;
  if (Number.isFinite(total) && total >= 0) parts.push(`ฝนสะสมที่คาด ${total} มม.`);
  if (parts.length === 0) return null;
  return parts.join(" · ");
}

export function formatDailyReport({ water, forecast, at }) {
  const lines = [`${APP_NAME} · รายงานประจำวัน`, `${dateInBangkok.format(at)} · คลองบางบัว`];
  const measuredAt = Date.parse(water?.measuredAt);
  const hasReading = Number.isFinite(water?.waterLevel) && water.unit === "m"
    && Number.isFinite(measuredAt) && measuredAt <= at && ["fresh", "stale"].includes(water.dataStatus);
  const freshUntil = Date.parse(water?.freshUntil);
  const isFresh = hasReading && water.dataStatus === "fresh"
    && (!Number.isFinite(freshUntil) || freshUntil > at);

  if (hasReading) {
    const unit = waterUnit(water.verticalDatum);
    const ageLabel = isFresh ? "ระดับน้ำล่าสุด" : "ระดับน้ำครั้งล่าสุดที่มี (ข้อมูลเก่า)";
    lines.push(`${ageLabel}: ${water.waterLevel.toFixed(2)} ${unit} · วัด ${timeInBangkok.format(measuredAt)} น.`);
    if (isFresh && water.source === "popnix" && Number.isFinite(water.delta)) {
      const sign = water.delta > 0 ? "+" : "";
      lines.push(`เทียบกับ ${MONITORING.comparisonMinutes} นาทีก่อน: ${sign}${water.delta.toFixed(2)} ม.`);
    }

    const thresholds = [];
    if (water.verticalDatum && Number.isFinite(water.warningLevel)) {
      thresholds.push(`เฝ้าระวัง ${water.warningLevel.toFixed(2)} ${unit}`);
    }
    if (water.verticalDatum && Number.isFinite(water.criticalLevel)) {
      thresholds.push(`วิกฤต ${water.criticalLevel.toFixed(2)} ${unit}`);
    }
    if (thresholds.length > 0) lines.push(`เกณฑ์สถานี: ${thresholds.join(" · ")}`);
  } else {
    lines.push("ระดับน้ำล่าสุด: ไม่มีข้อมูลที่ใช้ได้");
  }

  lines.push(`ความน่ากังวลจากระดับน้ำ: ${waterRisk(water, isFresh)}`);
  const rain = rainSummary(forecast, at);
  lines.push(rain ? `พยากรณ์ฝนใกล้ SPU: ${rain}` : "พยากรณ์ฝนใกล้ SPU: ยังไม่มีข้อมูลสำหรับวันนี้");
  if (hasReading) lines.push(waterSourceCredit(water.source));
  if (rain) lines.push("พยากรณ์โดย Open-Meteo · https://open-meteo.com/ · CC BY 4.0 https://creativecommons.org/licenses/by/4.0/");
  return lines.join("\n");
}

