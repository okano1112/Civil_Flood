import { ExternalLink } from "lucide-react";
import { MONITORING } from "@/config";
import { POPNIX_PAGES } from "@/data-sources";
import { useDashboard } from "@/data/dashboard";
import { useSceneRain } from "@/data/sceneRain";
import { useDebug } from "@/simulation/DebugContext";
import { formatDate, isNumber } from "@/lib/format";
import { Attribution, LiveDataNotice, PageHeading, Panel, QueryState } from "@/components/Monitoring";
import { WaterwayScene } from "@/components/WaterwayScene";

export function RiverPage() {
  const debug = useDebug();
  const { query, snapshot, now } = useDashboard();
  const { river, name } = MONITORING.riverStation;
  const station = snapshot?.river;
  const rain = useSceneRain(station ? "river" : null, now);

  return (
    <div className="page-stack">
      <PageHeading
        title={river}
        action={!debug && (
          <a className="text-link" href={POPNIX_PAGES.chaoPhraya} target="_blank" rel="noreferrer">
            ดูแม่น้ำเจ้าพระยาที่ POPNIX <ExternalLink size={15} aria-hidden="true" />
          </a>
        )}
      >
        {name} · กรุงเทพมหานคร{debug && " · ค่าจำลอง"}
      </PageHeading>
      {station ? (
        <>
          <LiveDataNotice query={query} status={station.dataStatus} />
          <WaterwayScene station={station} rain={rain} now={now} river />
          {!station.simulated && isNumber(station.fetchedAt) && <p className="small-text">รับข้อมูลสำเร็จล่าสุด {formatDate(station.fetchedAt)} · เวลาไทย</p>}
        </>
      ) : (
        <Panel title="ระดับน้ำล่าสุด">
          <QueryState query={query} emptyTitle="ไม่พบสถานีปากคลองตลาดในข้อมูลแม่น้ำเจ้าพระยา" />
        </Panel>
      )}
      <Attribution source={debug ? "simulation" : undefined} sourceUrl={POPNIX_PAGES.chaoPhraya} agency={station?.agency} extra />
    </div>
  );
}
