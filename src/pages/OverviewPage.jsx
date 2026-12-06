import { ChartNoAxesCombined } from "lucide-react";
import { Link } from "react-router-dom";
import { MONITORING } from "@/config";
import { HistoryPanel } from "@/components/HistoryPanel";
import { CanalStationUnavailable, DataNotice, PageHeading, StationSelect, StationSummary } from "@/components/Monitoring";
import { useCanalStation } from "@/lib/useCanalStation";

export function OverviewPage() {
  const { query, stations, station, selectStation } = useCanalStation();
  const stationId = station?.id ?? MONITORING.primaryStationId;
  const search = new URLSearchParams({ station: stationId });

  return (
    <div className="page-stack">
      <PageHeading
        title="ภาพรวมระดับน้ำ"
        action={<StationSelect stations={stations} value={stationId} onChange={selectStation} />}
      >
        คลองบางบัว · มหาวิทยาลัยศรีปทุม วิทยาเขตบางเขน
      </PageHeading>

      {station && <DataNotice query={query} measuredAt={station.measuredAt} />}
      <div className="overview-grid">
        {station ? (
          <StationSummary station={station} query={query} detailsUrl={`/water?${search}`} />
        ) : (
          <CanalStationUnavailable query={query} />
        )}
        <HistoryPanel
          stationId={stationId}
          hours={24}
          title="ระดับน้ำใน 24 ชั่วโมง"
          action={(
            <Link className="text-link" to={`/history?${search}`}>
              <ChartNoAxesCombined size={17} aria-hidden="true" /> ดูข้อมูลย้อนหลัง
            </Link>
          )}
        />
      </div>
    </div>
  );
}
