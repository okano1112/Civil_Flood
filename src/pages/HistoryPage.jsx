import { useState } from "react";
import { Activity } from "lucide-react";
import { MONITORING, HISTORY_RANGES } from "@/config";
import { HistoryPanel } from "@/components/HistoryPanel";
import { PageHeading, StationSelect } from "@/components/Monitoring";
import { useCanalStation } from "@/lib/useCanalStation";

export function HistoryPage() {
  const { stations, station, selectStation } = useCanalStation();
  const [hours, setHours] = useState(24);
  const stationId = station?.id ?? MONITORING.primaryStationId;

  return (
    <div className="page-stack">
      <PageHeading
        title="ข้อมูลระดับน้ำย้อนหลัง"
        action={<StationSelect stations={stations} value={stationId} onChange={selectStation} />}
      >
        <Activity size={16} aria-hidden="true" /> {station?.name ?? "คลองบางบัว"} · สถานี {stationId} · เวลาไทย
      </PageHeading>

      <fieldset className="range-options">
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
      </fieldset>
      <HistoryPanel stationId={stationId} hours={hours} />
    </div>
  );
}
