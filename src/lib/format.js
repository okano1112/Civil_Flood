const fullDate = new Intl.DateTimeFormat("th-TH-u-ca-gregory-nu-latn", {
  day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit",
  hourCycle: "h23", timeZone: "Asia/Bangkok",
});
const shortTime = new Intl.DateTimeFormat("th-TH-u-ca-gregory-nu-latn", {
  hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "Asia/Bangkok",
});
const shortDate = new Intl.DateTimeFormat("th-TH-u-ca-gregory-nu-latn", {
  day: "numeric", month: "short", timeZone: "Asia/Bangkok",
});

export const isNumber = (value) => Number.isFinite(value);
export function timestampMs(value) {
  const timestamp = typeof value === "string" ? Date.parse(value) : NaN;
  return isNumber(timestamp) ? timestamp : null;
}

export function elevationUnit({ unit, verticalDatum }) {
  if (unit === "m") return verticalDatum === "MSL" ? "ม.รทก." : "ม.";
  return unit ?? "";
}

export const formatDate = (value) => isNumber(value) ? fullDate.format(value) : "ไม่มีข้อมูล";
export const formatChartTime = (value, hours) => (hours <= 24 ? shortTime : shortDate).format(value);
export const formatNumber = (value, precision = 2) => isNumber(value) ? value.toFixed(precision) : "—";
export const formatSigned = (value, precision = 2) => isNumber(value) && value > 0
  ? "+" + formatNumber(value, precision) : formatNumber(value, precision);

export function isOld(record, measuredAt, minutes, now = Date.now()) {
  return record?.upstreamStale === true
    || record?.value?.summary?.stale === true
    || record?.value?.summary?.scrapeFailing === true
    || (isNumber(measuredAt) && now - measuredAt > minutes * 60_000);
}

export function distanceKm(from, to) {
  const rad = Math.PI / 180;
  const dLat = (to.lat - from.lat) * rad;
  const dLng = (to.lng - from.lng) * rad;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(from.lat * rad) * Math.cos(to.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.min(1, Math.sqrt(a)));
}
