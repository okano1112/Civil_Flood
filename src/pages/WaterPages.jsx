import { useState } from "react";
import { Activity, ChartNoAxesCombined } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import { MONITORING, HISTORY_RANGES } from "@/config";
import { POPNIX_PAGES } from "@/data-sources";
import { useOverview } from "@/data/queries";
import { useSceneRain } from "@/data/sceneRain";
import { useSceneClock } from "@/lib/useSceneClock";
import {
  Attribution, DataNotice, PageHeading, Panel, QueryState,
  StationDetails, StationSelect, StationSummary,
} from "@/components/Monitoring";
import { HistoryPanel } from "@/components/HistoryPanel";
import { WaterProfile } from "@/components/WaterProfile";
import { WaterwayScene } from "@/components/WaterwayScene";

function useSelectedStation() {
  const query = useOverview();
  const [params, setParams] = useSearchParams();
  const selected = Number(params.get("station") ?? MONITORING.primaryStationId);
  const stations = query.data?.value.stations ?? [];
  const station = stations.find(({ id }) => id === selected) ?? stations[0];
  function setSelected(id) {
    setParams((previous) => {
      const next = new URLSearchParams(previous);
      next.set("station", String(id));
      return next;
    }, { replace: true });
  }
  return { query, stations, station, setSelected };
}

function StationUnavailable({ query }) {
  return (
    <Panel title="สถานีคลองบางบัว">
      <QueryState query={query} emptyTitle="ไม่พบสถานีเป้าหมายในข้อมูล POPNIX" />
      <Attribution />
    </Panel>
  );
}

export function OverviewPage() {
  const { query, stations, station, setSelected } = useSelectedStation();
  const stationId = station?.id ?? MONITORING.primaryStationId;
  const search = new URLSearchParams({ station: stationId }).toString();
  return (
    <div className="page-stack">
      <PageHeading title="ภาพรวมระดับน้ำ" action={<StationSelect stations={stations} value={stationId} onChange={setSelected} />}>
        คลองบางบัว · มหาวิทยาลัยศรีปทุม วิทยาเขตบางเขน
      </PageHeading>
      {station && <DataNotice query={query} measuredAt={station.measuredAt} />}
      <div className="overview-grid">
        {station ? <StationSummary station={station} query={query} detailsUrl={"/water?" + search} /> : <StationUnavailable query={query} />}
        <HistoryPanel
          stationId={stationId}
          hours={24}
          title="ระดับน้ำใน 24 ชั่วโมง"
          action={<Link className="text-link" to={"/history?" + search}><ChartNoAxesCombined size={17} /> ดูข้อมูลย้อนหลัง</Link>}
        />
      </div>
    </div>
  );
}

export function WaterPage() {
  const { query, stations, station, setSelected } = useSelectedStation();
  const now = useSceneClock();
  const rain = useSceneRain(station?.id === MONITORING.primaryStationId ? "canal" : null);
  return (
    <div className="page-stack">
      <PageHeading title="คลองบางบัว" action={<StationSelect stations={stations} value={station?.id} onChange={setSelected} />}>
        {station ? <>{station.name} · สถานี {station.id} · </> : null}มหาวิทยาลัยศรีปทุม วิทยาเขตบางเขน
      </PageHeading>
      {station ? (
        <>
          <DataNotice query={query} measuredAt={station.measuredAt} />
          <div>
            <WaterwayScene station={station} rain={rain} now={now} />
            <Attribution sourceUrl={POPNIX_PAGES.canalStation.replace("{id}", station.id)} />
          </div>
          <details className="panel profile-panel waterway-profile-details">
            <summary>หน้าตัดคลองและฝนใกล้สถานี</summary>
            <WaterProfile station={station} sceneRain={rain} />
            <p className="small-text">ม.รทก. คือเมตรเทียบระดับน้ำทะเลปานกลาง ค่าติดลบแสดงระดับที่ต่ำกว่าจุดอ้างอิงนี้</p>
            <Attribution extra />
          </details>
          <StationDetails station={station} query={query} />
        </>
      ) : <StationUnavailable query={query} />}
    </div>
  );
}

export function HistoryPage() {
  const { stations, station, setSelected } = useSelectedStation();
  const [hours, setHours] = useState(24);
  const id = station?.id ?? MONITORING.primaryStationId;
  return (
    <div className="page-stack">
      <PageHeading title="ข้อมูลระดับน้ำย้อนหลัง" action={<StationSelect stations={stations} value={id} onChange={setSelected} />}>
        <Activity size={16} aria-hidden="true" /> {station?.name ?? "คลองบางบัว"} · สถานี {id} · เวลาไทย
      </PageHeading>
      <fieldset className="range-options">
        <legend className="sr-only">ช่วงเวลาย้อนหลัง</legend>
        {HISTORY_RANGES.map((range) => (
          <button key={range.hours} type="button" aria-pressed={hours === range.hours} onClick={() => setHours(range.hours)}>
            {range.label}
          </button>
        ))}
      </fieldset>
      <HistoryPanel stationId={id} hours={hours} />
    </div>
  );
}
