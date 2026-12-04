import { lazy, Suspense } from "react";
import { useHistory } from "@/data/queries";
import { formatDate, isNumber } from "@/lib/format";
import { Attribution, DataNotice, EmptyState, Loading, Panel, QueryState } from "./Monitoring";

const HistoryChart = lazy(() => import("./HistoryChart"));

export function HistoryPanel({ stationId, hours, action, title = "ระดับน้ำย้อนหลัง" }) {
  const query = useHistory(stationId, hours);
  const data = query.data?.value;
  const latest = data?.points.findLast((point) => isNumber(point.waterLevel))?.at;
  return (
    <Panel title={title} action={action}>
      {stationId === null
        ? <EmptyState title="ยังไม่มีสถานีสำหรับแสดงกราฟ" />
        : !data ? <QueryState query={query} emptyTitle="ไม่มีข้อมูลย้อนหลัง" /> : (
          <>
            <DataNotice query={query} measuredAt={latest} minutes={data.aggregated ? 180 : 45} />
            {latest === undefined ? <EmptyState title="ไม่มีค่าระดับน้ำในช่วงที่เลือก" /> : (
              <>
                {data.aggregated && <p className="panel-note">ค่าระดับน้ำเฉลี่ยพร้อมค่าสูงสุดและต่ำสุดตามช่วงที่ POPNIX รวมข้อมูล</p>}
                <Suspense fallback={<Loading title="กำลังเตรียมกราฟ" />}><HistoryChart data={data} /></Suspense>
                <p className="small-text">จุดล่าสุดในกราฟ {formatDate(latest)} · เวลาไทย</p>
              </>
            )}
          </>
        )}
      <Attribution />
    </Panel>
  );
}
