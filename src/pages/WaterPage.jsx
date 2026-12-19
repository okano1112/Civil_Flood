import { lazy, Suspense } from "react";
import { POPNIX_PAGES } from "@/data-sources";
import { useDebug } from "@/simulation/DebugContext";
import { useDashboard } from "@/data/dashboard";
import { useSceneRain } from "@/data/sceneRain";
import { Attribution, CanalStationUnavailable, LiveDataNotice, PageHeading, StationDetails } from "@/components/Monitoring";
import { WaterProfile } from "@/components/WaterProfile";
import { WaterwayScene } from "@/components/WaterwayScene";

const LiveCampus = lazy(() => import("@/simulation/CampusScene").then(({ LiveCampus }) => ({ default: LiveCampus })));

export function WaterPage() {
  const debug = useDebug();
  const { query, snapshot, now } = useDashboard();
  const station = snapshot?.water;
  const rain = useSceneRain(station ? "canal" : null, now);

  return (
    <div className="page-stack">
      <PageHeading title="คลองบางบัว">
        {station && <>{station.name} · สถานี {station.providerStationId ?? station.id} · </>}
        มหาวิทยาลัยศรีปทุม วิทยาเขตบางเขน{debug && " · ค่าจำลอง"}
      </PageHeading>

      {station ? (
        <>
          <LiveDataNotice query={query} status={station.dataStatus} />
          <div>
            <WaterwayScene station={station} rain={rain} now={now} />
            <Attribution source={debug ? "simulation" : station.source} sourceUrl={POPNIX_PAGES.canalStation.replace("{id}", station.id)} />
          </div>
          <Suspense fallback={<p className="body-text">กำลังโหลดผังมหาวิทยาลัย…</p>}>
            {debug ? debug.campus : <LiveCampus station={station} />}
          </Suspense>
          <details className="panel profile-panel waterway-profile-details">
            <summary>หน้าตัดคลองและฝนใกล้สถานี</summary>
            <WaterProfile station={station} sceneRain={rain} rainfall={snapshot.rainfall} now={now} />
            {station.verticalDatum === "MSL" && (
              <p className="small-text">ม.รทก. คือเมตรเทียบระดับน้ำทะเลปานกลาง ค่าติดลบแสดงระดับที่ต่ำกว่าจุดอ้างอิงนี้</p>
            )}
            <Attribution extra source={station.simulated ? "simulation" : undefined} />
          </details>
          <StationDetails station={station} />
        </>
      ) : (
        <CanalStationUnavailable query={query} updatedAt={snapshot?.lastWaterUpdate} />
      )}
    </div>
  );
}
