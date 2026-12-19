import { useState } from "react";
import { Activity } from "lucide-react";
import { MONITORING, HISTORY_RANGES } from "@/config";
import { HistoryPanel } from "@/components/HistoryPanel";
import { PageHeading } from "@/components/Monitoring";
import { useDebug } from "@/simulation/DebugContext";

export function HistoryPage() {
  const [hours, setHours] = useState(24);
  const debug = useDebug();
  const stationId = MONITORING.primaryStationId;

  return (
    <div className="page-stack">
      <PageHeading title={debug ? "ประวัติการจำลองระดับน้ำ" : "ข้อมูลระดับน้ำย้อนหลัง"}>
        <Activity size={16} aria-hidden="true" /> คลองบางบัว · สถานี {stationId} · เวลาไทย
      </PageHeading>

      {!debug && <fieldset className="range-options">
        <legend className="sr-only">ช่วงเวลาย้อนหลัง</legend>
        {HISTORY_RANGES.map((range) => (
          <button
            key={range.hours}
            type="button"
            aria-pressed={hours === range.hours}
            onClick={() => setHours(range.hours)}
          >
            {range.label}
          </button>
        ))}
      </fieldset>}
      <HistoryPanel stationId={stationId} hours={hours} />
    </div>
  );
}
