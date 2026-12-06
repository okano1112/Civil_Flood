import { AlertCircle, Clock3, CloudOff, Database, LoaderCircle, MapPin, Radio } from "lucide-react";
import { Link } from "react-router-dom";
import { MONITORING } from "@/config";
import { POPNIX_PAGES } from "@/data-sources";
import { formatDate, formatNumber, formatSigned, isNumber, isOld } from "@/lib/format";
import { Button } from "./ui/button";

const STATUS = {
  ok: ["ต่ำกว่าเกณฑ์เฝ้าระวัง", "normal"],
  warn: ["ถึงเกณฑ์เฝ้าระวัง", "warning"],
  crit: ["ถึงระดับวิกฤต", "critical"],
  unk: ["ไม่มีเกณฑ์เปรียบเทียบ", "neutral"],
  none: ["ไม่มีข้อมูลระดับน้ำ", "neutral"],
};
const TREND = { up: "เพิ่มขึ้น", down: "ลดลง", flat: "ทรงตัว" };

export function PageHeading({ title, children, action }) {
  return (
    <div className="page-heading">
      <div><h1>{title}</h1>{children && <p>{children}</p>}</div>
      {action}
    </div>
  );
}

export function Panel({ title, children, action, className = "" }) {
  return (
    <section className={`panel ${className}`}>
      {title && <header className="panel-header"><h2>{title}</h2>{action}</header>}
      {children}
    </section>
  );
}

export function Attribution({ extra, agency, sourceUrl = POPNIX_PAGES.home }) {
  const agencies = [extra && "สถาบันสารสนเทศทรัพยากรน้ำ (สสน.)", agency && agency !== "สสน." && agency !== "กทม." && agency]
    .filter(Boolean);
  return (
    <p className="attribution">
      <Database size={15} aria-hidden="true" />
      <span>ข้อมูล: สำนักการระบายน้ำ กรุงเทพมหานคร ผ่าน <a href={sourceUrl} target="_blank" rel="noreferrer">POPNIX Flood (flood.pop.in.th)</a>
        {agencies.length > 0 && <> · {agencies.join(" · ")}</>}
      </span>
    </p>
  );
}

export function EmptyState({ title, children, loading, error, retry }) {
  const Icon = loading ? LoaderCircle : error ? CloudOff : Database;
  return (
    <div className="empty-state" role={error ? "alert" : "status"}>
      <span className="state-icon"><Icon className={loading ? "loading-icon" : ""} size={24} aria-hidden="true" /></span>
      <strong>{title}</strong>
      {children && <p>{children}</p>}
      {retry && <Button onClick={retry} variant="primary">ลองใหม่</Button>}
    </div>
  );
}

export function Loading({ title = "กำลังโหลดข้อมูลจาก POPNIX" }) {
  return <EmptyState loading title={title} />;
}

export function QueryState({ query, emptyTitle }) {
  if (query.isPending) return <Loading />;
  if (query.isError) {
    return <EmptyState error title="ไม่มีข้อมูลให้แสดง" retry={() => query.refetch()}>{query.error.message}</EmptyState>;
  }
  return <EmptyState title={emptyTitle} />;
}

export function CanalStationUnavailable({ query }) {
  return (
    <Panel title="สถานีคลองบางบัว">
      <QueryState query={query} emptyTitle="ไม่พบสถานีเป้าหมายในข้อมูล POPNIX" />
      <Attribution />
    </Panel>
  );
}

export function isStaleReading(query, measuredAt, minutes) {
  return Boolean(query.isError || query.data?.restored || isOld(query.data, measuredAt, minutes));
}

export function DataNotice({ query, measuredAt, minutes = MONITORING.canalStaleMinutes }) {
  if (!query.data || !isStaleReading(query, measuredAt, minutes)) return null;
  return (
    <div className="data-notice" role="status">
      <AlertCircle size={19} aria-hidden="true" />
      <span><strong>ข้อมูลเก่า</strong> · {query.isError ? query.error.message : "แสดงข้อมูลตามเวลาที่ตรวจวัดล่าสุด"}</span>
      {query.isError && <Button onClick={() => query.refetch()}>ลองใหม่</Button>}
    </div>
  );
}

export function StationSelect({ stations, value, onChange }) {
  if (stations.length < 2) return null;
  return (
    <label className="field field-inline">
      <span>สถานีตรวจวัด</span>
      <select value={value ?? ""} onChange={(event) => onChange(Number(event.target.value))}>
        {stations.map((station) => <option key={station.id} value={station.id}>{station.name} · {station.id}</option>)}
      </select>
    </label>
  );
}

export function StationStatus({ station }) {
  const [label, tone] = STATUS[isNumber(station.waterLevel) ? station.level : "none"] ?? STATUS.unk;
  return <span className={`status-pill status-${tone}`}>{label}</span>;
}

export function StationSummary({ station, query, detailsUrl }) {
  const stale = isStaleReading(query, station.measuredAt, MONITORING.canalStaleMinutes);
  return (
    <Panel title="ระดับน้ำล่าสุด" className="reading-card">
      <div className="station-label"><MapPin size={18} aria-hidden="true" /> {station.name} <span>สถานี {station.id}</span></div>
      <div className="reading">
        {isNumber(station.waterLevel) ? <><strong>{formatNumber(station.waterLevel)}</strong><span>ม.รทก.</span></> : <strong className="no-reading">ไม่มีข้อมูล</strong>}
      </div>
      <div className="status-group">
        <StationStatus station={station} />
        <span className={`status-pill status-${stale ? "warning" : "neutral"}`}>
          {stale ? "ข้อมูลเก่า" : station.measuredAt === null ? "ไม่มีเวลาตรวจวัด" : "ตามรอบตรวจวัด"}
        </span>
      </div>
      <dl className="reading-meta">
        <div><dt><Clock3 size={16} aria-hidden="true" /> ตรวจวัดเมื่อ (เวลาไทย)</dt><dd>{formatDate(station.measuredAt)}</dd></div>
      </dl>
      <Link className="text-link overview-detail-link" to={detailsUrl}>ดูรายละเอียดสถานี</Link>
      <Attribution />
    </Panel>
  );
}

export function StationDetails({ station, query }) {
  return (
    <Panel title="รายละเอียดการตรวจวัด" className="station-details">
      <StationStatus station={station} />
      <dl className="reading-meta">
        <div><dt><Radio size={16} aria-hidden="true" /> การส่งข้อมูล</dt><dd>{station.online === true ? "ส่งข้อมูล" : station.online === false ? "หยุดส่งข้อมูล" : "ไม่ทราบสถานะ"}</dd></div>
        <div><dt><Clock3 size={16} aria-hidden="true" /> ตรวจวัดเมื่อ (เวลาไทย)</dt><dd>{formatDate(station.measuredAt)}</dd></div>
        <div><dt>อัปเดตจากต้นทาง</dt><dd>{formatDate(query.data?.value.summary.generatedAt)}</dd></div>
        <div>
          <dt>การเปลี่ยนแปลงใน {MONITORING.comparisonMinutes} นาที</dt>
          <dd>{isNumber(station.delta) ? formatSigned(station.delta) + " ม." : "ไม่มีข้อมูล"}
            {TREND[station.trend] && <> · {TREND[station.trend]}</>}
          </dd>
        </div>
      </dl>
      <StationLocation station={station} />
      <Attribution />
    </Panel>
  );
}

export function StationLocation({ station }) {
  if (station.lat === null || station.lng === null) return <span className="muted">ไม่มีพิกัดสถานี</span>;
  return (
    <Link className="text-link" to="/map">
      <MapPin size={17} aria-hidden="true" /> ดูสถานีบนแผนที่ <span className="muted">{station.lat.toFixed(5)}, {station.lng.toFixed(5)}</span>
    </Link>
  );
}
