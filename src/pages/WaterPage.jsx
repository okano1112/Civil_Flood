import { MONITORING } from "@/config";
import { POPNIX_PAGES } from "@/data-sources";
import { useSceneRain } from "@/data/sceneRain";
import { useCanalStation } from "@/lib/useCanalStation";
import { useSceneClock } from "@/lib/useSceneClock";
import { Attribution, CanalStationUnavailable, DataNotice, PageHeading, StationDetails, StationSelect } from "@/components/Monitoring";
import { WaterProfile } from "@/components/WaterProfile";
import { WaterwayScene } from "@/components/WaterwayScene";

export function WaterPage() {
  const { query, stations, station, selectStation } = useCanalStation();
  const now = useSceneClock();
  const showLocalRain = station?.id === MONITORING.primaryStationId;
  const rain = useSceneRain(showLocalRain ? "canal" : null);

  return (
    <div className="page-stack">
      <PageHeading
        title="คลองบางบัว"
        action={<StationSelect stations={stations} value={station?.id} onChange={selectStation} />}
      >
        {station && <>{station.name} · สถานี {station.id} · </>}
        มหาวิทยาลัยศรีปทุม วิทยาเขตบางเขน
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
      ) : (
        <CanalStationUnavailable query={query} />
      )}
    </div>
  );
}
