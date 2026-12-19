import { lazy, Suspense, useId, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { historyQueryOptions } from "@/data/dashboard";
import { useDebug } from "@/simulation/DebugContext";
import { formatDate, formatNumber, isNumber } from "@/lib/format";
import { Attribution, DataNotice, EmptyState, Loading, Panel, QueryState } from "./Monitoring";
import { Button } from "./ui/button";

const HistoryChart = lazy(() => import("./HistoryChart"));

function SimulationHistory({ history }) {
  const data = useMemo(() => ({
    simulated: true, unit: "m", verticalDatum: "MSL", points: history ?? [],
  }), [history]);
  const latest = data.points.at(-1);
  if (!latest) return (
    <EmptyState title="ยังไม่มีประวัติจำลอง">ปรับระดับคลองบางบัวแล้วกดใช้ค่า เพื่อเพิ่มจุดในกราฟ</EmptyState>
  );
  return (
    <>
      <p className="panel-note">แสดงเฉพาะค่าจำลอง {data.points.length} ครั้ง เรียงตามลำดับที่กำหนด</p>
      <Suspense fallback={<Loading title="กำลังเตรียมกราฟ" />}><HistoryChart data={data} /></Suspense>
      <p className="small-text">ค่าจำลองล่าสุด {formatNumber(latest.waterLevel)} ม.รทก. · {formatDate(latest.at)} · เวลาไทย</p>
    </>
  );
}

function LiveHistory({ stationId, hours }) {
  const query = useQuery(historyQueryOptions(stationId, hours));
  const data = query.data;
  if (!data) return <QueryState query={query} emptyTitle="ไม่มีข้อมูลย้อนหลัง" />;

  const latest = data.points.findLast((point) => isNumber(point.waterLevel))?.at;
  return (
    <>
      <DataNotice query={query} measuredAt={latest} minutes={data.aggregated ? 180 : 45} />
      {latest === undefined ? <EmptyState title="ไม่มีค่าระดับน้ำในช่วงที่เลือก" /> : (
        <>
          {data.aggregated && <p className="panel-note">ค่าระดับน้ำเฉลี่ยพร้อมค่าสูงสุดและต่ำสุดตามช่วงที่ POPNIX รวมข้อมูล</p>}
          <Suspense fallback={<Loading title="กำลังเตรียมกราฟ" />}><HistoryChart data={data} /></Suspense>
          <p className="small-text">จุดล่าสุดในกราฟ {formatDate(latest)} · เวลาไทย</p>
        </>
      )}
      <Attribution />
    </>
  );
}

export function HistoryPanel({ stationId, hours, action, title = "ระดับน้ำย้อนหลัง", loadOnDemand = false }) {
  const debug = useDebug();
  const [expanded, setExpanded] = useState(false);
  const id = useId();
  const visible = !loadOnDemand || expanded;
  return (
    <Panel title={debug ? "ระดับน้ำในการจำลองครั้งนี้" : title} action={action} className={visible ? "" : "history-panel-collapsed"}>
      {loadOnDemand && (
        <Button aria-expanded={expanded} aria-controls={id} onClick={() => setExpanded((previous) => !previous)}>
          {expanded ? "ซ่อนกราฟ" : "แสดงกราฟระดับน้ำ"}
        </Button>
      )}
      <div id={id} hidden={!visible}>
        {visible && (debug ? <SimulationHistory history={debug.history} /> : <LiveHistory stationId={stationId} hours={hours} />)}
      </div>
    </Panel>
  );
}
