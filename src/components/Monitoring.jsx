import { AlertCircle, Clock3, CloudOff, Database, LoaderCircle, MapPin, Radio } from "lucide-react";
import { useMonitoringPath } from "@/simulation/DebugContext";
import { Link } from "react-router-dom";
import { MONITORING } from "@/config";
import { BANGKOK_WATER_PAGE, POPNIX_PAGES } from "@/data-sources";
import { elevationUnit, formatDate, formatNumber, formatSigned, isNumber, isOld } from "@/lib/format";
import { Button } from "./ui/button";

const STATUS = {
  ok: ["ต่ำกว่าเกณฑ์เฝ้าระวัง", "normal"],
  warn: ["ถึงเกณฑ์เฝ้าระวัง", "warning"],
  crit: ["ถึงระดับวิกฤต", "critical"],
  normal: ["ต่ำกว่าเกณฑ์เตือนภัย", "normal"],
  watch: ["เฝ้าระวัง", "warning"],
  warning: ["เฝ้าระวัง", "warning"],
  critical: ["ถึงระดับวิกฤต", "critical"],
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

export function Attribution({ extra, agency, source = "popnix", sourceUrl = POPNIX_PAGES.home }) {
  if (source === "simulation") return <p className="attribution"><Database size={15} /> ค่าทดสอบในเบราว์เซอร์นี้</p>;
  if (source === "bma") {
    return (
      <p className="attribution">
        <Database size={15} aria-hidden="true" />
        <span>ข้อมูลโดยตรงจาก <a href={BANGKOK_WATER_PAGE} target="_blank" rel="noreferrer">สำนักการระบายน้ำ กรุงเทพมหานคร</a></span>
      </p>
    );
  }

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

export function Loading({ title = "กำลังโหลดข้อมูลตรวจวัด" }) {
  return <EmptyState loading title={title} />;
}

export function QueryState({ query, emptyTitle }) {
  if (query.isPending) return <Loading />;
  if (query.isError) {
    return <EmptyState error title="ไม่มีข้อมูลให้แสดง" retry={() => query.refetch()}>{query.error.message}</EmptyState>;
  }
  return <EmptyState title={emptyTitle} />;
}

export function CanalStationUnavailable({ query, updatedAt, children }) {
  return (
    <Panel title="สถานีคลองบางบัว">
      <QueryState query={query} emptyTitle="ยังไม่มีข้อมูลระดับน้ำล่าสุดของสถานี" />
      {isNumber(updatedAt) && <p className="panel-note">รับข้อมูลสำเร็จล่าสุด {formatDate(updatedAt)} · เวลาไทย</p>}
      {children}
    </Panel>
  );
}

export function isStaleReading(query, measuredAt, minutes, now) {
  return Boolean(query.isError || query.data?.restored || isOld(query.data, measuredAt, minutes, now));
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

export function LiveDataNotice({ query, status }) {
  if (status !== "stale" && status !== "partial") return null;
  return (
    <div className="data-notice" role="status">
      <AlertCircle size={19} aria-hidden="true" />
      <span>
        {status === "stale"
          ? <><strong>ข้อมูลเก่า</strong> · แสดงค่าตรวจวัดครั้งก่อน</>
          : <><strong>ข้อมูลบางส่วน</strong> · ข้อมูลบางรายการล่าช้าหรือยังไม่พร้อม</>}
      </span>
      {query.isError && <Button onClick={() => query.refetch()}>ลองใหม่</Button>}
    </div>
  );
}

export function StationStatus({ station, stale = station.dataStatus === "stale" }) {
  if (stale) return null;
  const [label, tone] = STATUS[isNumber(station.waterLevel) ? station.waterStatus ?? station.level : "none"] ?? STATUS.unk;
  return <span className={`status-pill status-${tone}`}>{label}</span>;
}

function FreshnessBadge({ status, simulated }) {
  if (simulated) return <span className="status-pill status-neutral">ค่าทดสอบ</span>;
  return <span className={`status-pill status-${status === "stale" ? "warning" : "neutral"}`}>
    {status === "stale" ? "ข้อมูลเก่า" : "ข้อมูลล่าสุด"}
  </span>;
}

export function ReadingSource({ station }) {
  if (station.simulated) return "ค่าทดสอบ";
  if (!station.source) return "ไม่มีข้อมูล";
  return `${station.source === "bma" ? "สำนักการระบายน้ำ กทม." : "POPNIX Flood"}${station.failover ? " · แหล่งสำรอง" : ""}`;
}

function ReferenceReading({ value, station }) {
  return isNumber(value) ? `${formatNumber(value)} ${elevationUnit(station)}` : "ไม่มีข้อมูล";
}

function ReadingMetadata({ station }) {
  return (
    <>
      <div><dt><Clock3 size={16} aria-hidden="true" /> {station.simulated ? "ทดสอบเมื่อ" : "ตรวจวัดเมื่อ"} (เวลาไทย)</dt><dd>{formatDate(station.measuredAt)}</dd></div>
      {!station.simulated && <div><dt>รับข้อมูลสำเร็จล่าสุด</dt><dd>{formatDate(station.lastSuccessfulAt ?? station.fetchedAt)}</dd></div>}
      <div><dt>แหล่งข้อมูล</dt><dd><ReadingSource station={station} /></dd></div>
    </>
  );
}

export function StationSummary({ station, detailsUrl, children }) {
  return (
    <Panel title="ระดับน้ำล่าสุด" className="reading-card">
      <div className="station-label"><MapPin size={18} aria-hidden="true" /> {station.name} <span>สถานี {station.providerStationId ?? station.id}</span></div>
      <div className="reading">
        <strong>{formatNumber(station.waterLevel)}</strong><span>{elevationUnit(station)}</span>
      </div>
      <div className="status-group">
        <StationStatus station={station} />
        <FreshnessBadge status={station.dataStatus} simulated={station.simulated} />
      </div>
      <dl className="reading-meta">
        <ReadingMetadata station={station} />
        <div><dt>เฝ้าระวัง BimClub</dt><dd><ReferenceReading value={station.warningLevel} station={station} /></dd></div>
        <div><dt>วิกฤต BimClub</dt><dd><ReferenceReading value={station.criticalLevel} station={station} /></dd></div>
        {isNumber(station.criticalReleaseLevel) && <div><dt>ปลดวิกฤตขาลง</dt><dd><ReferenceReading value={station.criticalReleaseLevel} station={station} /></dd></div>}
      </dl>
      <Link className="text-link overview-detail-link" to={detailsUrl}>ดูรายละเอียดสถานี</Link>
      {children}
      <Attribution source={station.source} />
    </Panel>
  );
}

export function StationDetails({ station }) {
  return (
    <Panel title="รายละเอียดการตรวจวัด" className="station-details">
      <div className="status-group">
        <StationStatus station={station} />
        <FreshnessBadge status={station.dataStatus} simulated={station.simulated} />
      </div>
      <dl className="reading-meta">
        {!station.simulated && <div><dt><Radio size={16} aria-hidden="true" /> การส่งข้อมูล</dt><dd>{station.online === true ? "ส่งข้อมูล" : station.online === false ? "หยุดส่งข้อมูล" : "ไม่ทราบสถานะ"}</dd></div>}
        <ReadingMetadata station={station} />
        <div><dt>ระดับอ้างอิง</dt><dd>{station.verticalDatum === "MSL" ? "ระดับน้ำทะเลปานกลาง" : station.verticalDatum ?? "ไม่ระบุ"}</dd></div>
        <div><dt>เฝ้าระวัง BimClub</dt><dd><ReferenceReading value={station.warningLevel} station={station} /></dd></div>
        <div><dt>วิกฤต BimClub</dt><dd><ReferenceReading value={station.criticalLevel} station={station} /></dd></div>
        {isNumber(station.criticalReleaseLevel) && <div><dt>ปลดวิกฤตขาลง</dt><dd><ReferenceReading value={station.criticalReleaseLevel} station={station} /></dd></div>}
        {[
          ["ระดับตลิ่ง", station.bankLevel],
          ["ระดับตลิ่งซ้าย", station.leftBankLevel],
          ["ระดับตลิ่งขวา", station.rightBankLevel],
          ["ระดับท้องคลอง", station.bedLevel],
        ].filter(([, value]) => isNumber(value)).map(([label, value]) => (
          <div key={label}><dt>{label}</dt><dd><ReferenceReading value={value} station={station} /></dd></div>
        ))}
        <div>
          <dt>การเปลี่ยนแปลงใน {MONITORING.comparisonMinutes} นาที</dt>
          <dd>{isNumber(station.delta) ? formatSigned(station.delta) + " ม." : "ไม่มีข้อมูล"}
            {TREND[station.trend] && <> · {TREND[station.trend]}</>}
          </dd>
        </div>
      </dl>
      <StationLocation station={station} />
      <Attribution source={station.source} />
    </Panel>
  );
}

export function StationLocation({ station }) {
  const path = useMonitoringPath();
  if (!isNumber(station.lat) || !isNumber(station.lng)) return <span className="muted">ไม่มีพิกัดสถานี</span>;
  return (
    <Link className="text-link" to={path("/map")}>
      <MapPin size={17} aria-hidden="true" /> ดูสถานีบนแผนที่ <span className="muted">{station.lat.toFixed(5)}, {station.lng.toFixed(5)}</span>
    </Link>
  );
}
