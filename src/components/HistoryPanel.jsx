import { lazy, Suspense, useId, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { historyQueryOptions } from "@/data/dashboard";
import { useDebug } from "@/simulation/DebugContext";
import { formatDate, formatNumber, isNumber } from "@/lib/format";
import { Attribution, DataNotice, EmptyState, Loading, Panel, QueryState } from "./Monitoring";
import { Button } from "./ui/button";

const HistoryChart = lazy(() => import("./HistoryChart"));

function HistoryContent({ stationId, hours }) {
  const query = useQuery(historyQueryOptions(stationId, hours));
  const data = query.data;
  const water = useDebug()?.snapshot.water;
  const testLevel = water?.simulated && water.id === stationId
    && data?.unit === water.unit && data?.verticalDatum === water.verticalDatum ? water.waterLevel : null;
  if (!data) return <QueryState query={query} emptyTitle="ไม่มีข้อมูลย้อนหลัง" />;

  const latest = data.points.findLast((point) => isNumber(point.waterLevel))?.at;
  return (
    <>
      <DataNotice query={query} measuredAt={latest} minutes={data.aggregated ? 180 : 45} />
      {latest === undefined ? <EmptyState title="ไม่มีค่าระดับน้ำในช่วงที่เลือก" /> : (
        <>
          {data.aggregated && <p className="panel-note">ค่าระดับน้ำเฉลี่ยพร้อมค่าสูงสุดและต่ำสุดตามช่วงที่ POPNIX รวมข้อมูล</p>}
          {isNumber(testLevel) && <p className="panel-note">เส้นประสีน้ำเงินเทียบค่าทดสอบ {formatNumber(testLevel)} ม.รทก. กับข้อมูลย้อนหลังจาก API</p>}
          <Suspense fallback={<Loading title="กำลังเตรียมกราฟ" />}><HistoryChart data={data} testLevel={testLevel} /></Suspense>
          <p className="small-text">จุดล่าสุดในกราฟ {formatDate(latest)} · เวลาไทย</p>
        </>
      )}
      <Attribution />
    </>
  );
}

export function HistoryPanel({ stationId, hours, action, title = "ระดับน้ำย้อนหลัง", loadOnDemand = false }) {
  const [expanded, setExpanded] = useState(false);
  const id = useId();
  const visible = !loadOnDemand || expanded;
  return (
    <Panel title={title} action={action} className={visible ? "" : "history-panel-collapsed"}>
      {loadOnDemand && (
        <Button aria-expanded={expanded} aria-controls={id} onClick={() => setExpanded((previous) => !previous)}>
          {expanded ? "ซ่อนกราฟ" : "แสดงกราฟระดับน้ำ"}
        </Button>
      )}
      <div id={id} hidden={!visible}>
        {visible && <HistoryContent stationId={stationId} hours={hours} />}
      </div>
    </Panel>
  );
}
