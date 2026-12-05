import { ExternalLink } from "lucide-react";
import { MONITORING } from "@/config";
import { POPNIX_PAGES } from "@/data-sources";
import { selectRiverStation } from "@/data/adapters";
import { useMapLayer } from "@/data/queries";
import { useSceneRain } from "@/data/sceneRain";
import { useSceneClock } from "@/lib/useSceneClock";
import { Attribution, DataNotice, PageHeading, Panel, QueryState } from "@/components/Monitoring";
import { WaterwayScene } from "@/components/WaterwayScene";

export function RiverPage() {
  const query = useMapLayer("river");
  const { river, name } = MONITORING.riverStation;
  const station = selectRiverStation(query.data?.value.stations);
  const now = useSceneClock();
  const rain = useSceneRain(station ? "river" : null);

  return (
    <div className="page-stack">
      <PageHeading
        title={river}
        action={(
          <a className="text-link" href={POPNIX_PAGES.chaoPhraya} target="_blank" rel="noreferrer">
            ดูแม่น้ำเจ้าพระยาที่ POPNIX <ExternalLink size={15} aria-hidden="true" />
          </a>
        )}
      >
        {name} · กรุงเทพมหานคร
      </PageHeading>
      {station ? (
        <>
          <DataNotice query={query} measuredAt={station.measuredAt} minutes={MONITORING.riverStaleMinutes} />
          <WaterwayScene station={station} rain={rain} now={now} river />
        </>
      ) : (
        <Panel title="ระดับน้ำล่าสุด">
          <QueryState query={query} emptyTitle="ไม่พบสถานีปากคลองตลาดในข้อมูลแม่น้ำเจ้าพระยา" />
        </Panel>
      )}
      <Attribution sourceUrl={POPNIX_PAGES.chaoPhraya} agency={station?.agency} extra />
    </div>
  );
}
