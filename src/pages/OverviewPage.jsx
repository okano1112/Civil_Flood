import { ChartNoAxesCombined } from "lucide-react";
import { useDebug, useMonitoringPath } from "@/simulation/DebugContext";
import { Link } from "react-router-dom";
import { CAMPUS, MONITORING } from "@/config";
import { HistoryPanel } from "@/components/HistoryPanel";
import { CanalStationUnavailable, LiveDataNotice, PageHeading, StationSummary } from "@/components/Monitoring";
import { nearbyRainfall, useDashboard } from "@/data/dashboard";
import { elevationUnit, formatDate, formatNumber, isNumber } from "@/lib/format";

function NearbyConditions({ snapshot }) {
  const path = useMonitoringPath();
  if (!snapshot) return null;
  const { river } = snapshot;
  const stations = nearbyRainfall(snapshot.rainfall, CAMPUS).filter(({ hour1 }) => isNumber(hour1));
  const rain = stations.find(({ dataStatus }) => dataStatus === "fresh") ?? stations[0];
  return (
    <dl className="reading-meta">
      <div>
        <dt><Link className="text-link" to={path("/river")}>แม่น้ำเจ้าพระยา</Link></dt>
        <dd>{river ? `${formatNumber(river.waterLevel)} ${elevationUnit(river)}` : "ไม่มีข้อมูล"}</dd>
        {river && <dd className="muted">{formatDate(river.measuredAt)}{river.dataStatus === "stale" && " · ข้อมูลเก่า"}</dd>}
      </div>
      <div>
        <dt><Link className="text-link" to={path("/rainfall")}>ฝน 1 ชม. ใกล้ SPU</Link></dt>
        <dd>{rain ? `${formatNumber(rain.hour1, 1)} มม.` : "ไม่มีข้อมูล"}</dd>
        {rain && <dd className="muted">{rain.name} · {formatDate(rain.measuredAt)}{rain.dataStatus === "stale" && " · ข้อมูลเก่า"}</dd>}
      </div>
    </dl>
  );
}

export function OverviewPage() {
  const path = useMonitoringPath();
  const debug = useDebug();
  const { query, snapshot } = useDashboard();
  const station = snapshot?.water;
  const stationId = MONITORING.primaryStationId;
  const search = new URLSearchParams({ station: stationId });

  return (
    <div className="page-stack">
      <PageHeading title={debug ? "ภาพรวมระดับน้ำจำลอง" : "ภาพรวมระดับน้ำ"}>
        คลองบางบัว · มหาวิทยาลัยศรีปทุม วิทยาเขตบางเขน
      </PageHeading>

      <LiveDataNotice query={query} status={snapshot?.status} />
      <div className="overview-grid">
        {station ? (
          <StationSummary station={station} detailsUrl={path(`/water?${search}`)}>
            <NearbyConditions snapshot={snapshot} />
          </StationSummary>
        ) : (
          <CanalStationUnavailable query={query} updatedAt={snapshot?.lastWaterUpdate}>
            <NearbyConditions snapshot={snapshot} />
          </CanalStationUnavailable>
        )}
        <HistoryPanel
          stationId={stationId}
          hours={24}
          loadOnDemand
          title="ระดับน้ำใน 24 ชั่วโมง"
          action={(
            <Link className="text-link" to={path(`/history?${search}`)}>
              <ChartNoAxesCombined size={17} aria-hidden="true" /> {debug ? "ดูประวัติจำลอง" : "ดูข้อมูลย้อนหลัง"}
            </Link>
          )}
        />
      </div>
    </div>
  );
}
