import { useState } from "react";
import { Waves } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatDate } from "@/lib/format";
import { stageLabel } from "./CampusScene";
import { LEVEL_RANGE, parseLevelCm, parseStreetMm } from "./campusFlood";
import { MAX_STREET_MM, FRONT_GATE } from "./campusSurvey";
import { withStage } from "./canalRoute";
import { STAGE_PRESETS, STAGE_RANGE } from "./model";

const examples = [...STAGE_PRESETS.map(({ value }) => value), 25, STAGE_RANGE.max];
const cm = (mm) => (mm / 10).toFixed(1);
const meters = (cm) => (cm / 100).toFixed(2);
const sources = { station: "ค่าจากสถานี", example: "ค่าตัวอย่าง", link: "ค่าจากลิงก์", test: "ค่าทดสอบ", saved: "กรณีที่บันทึก", demo: "สาธิต" };

function CanalControls({ input, draft, edit, change, live, loading, route }) {
  const { bankCm, waterCm, source, measuredAt } = input;
  const enteredCm = draft === null ? waterCm : parseLevelCm(draft);
  const stage = waterCm - bankCm;
  const setLevel = (value, animate) => change({ ...input, waterCm: value, source: "test" }, animate);
  return (
    <>
      <form onSubmit={(event) => { event.preventDefault(); if (enteredCm !== null) setLevel(enteredCm, true); }} noValidate>
        <label htmlFor="level">ระดับคลองเป้าหมาย <span>(ม.รทก.)</span></label>
        <div className="flood-input">
          <input id="level" type="number" inputMode="decimal" min={LEVEL_RANGE.min} max={LEVEL_RANGE.max} step="0.01"
            value={draft ?? meters(waterCm)} onChange={(e) => edit(e.target.value)}
            aria-invalid={enteredCm === null} aria-describedby="level-note" />
          <Button type="submit" variant="primary" disabled={enteredCm === null}>จำลอง</Button>
        </div>
        <p id="level-note">
          {enteredCm === null ? <span role="alert">กรอก −2 ถึง 3 เมตร ทศนิยมไม่เกิน 2 ตำแหน่ง</span>
            : enteredCm !== waterCm ? "กดจำลองเพื่อใช้ค่าใหม่"
            : <>{sources[source]} · {stageLabel(stage)}</>}
        </p>
      </form>
      <input className="flood-slider" aria-label="ปรับระดับน้ำคลองจำลอง" type="range" min={LEVEL_RANGE.min * 100}
        max={LEVEL_RANGE.max * 100} step="1" value={waterCm} aria-valuetext={meters(waterCm) + " ม.รทก."}
        onChange={(e) => setLevel(e.target.valueAsNumber, false)} />
      <p className="flood-hint">ระดับเทียบตลิ่ง (ซม.) · ตลิ่ง{measuredAt ? "สถานี" : "สมมติ"} {meters(bankCm)} ม.</p>
      <div className="canal-examples" role="group" aria-label="ระดับตัวอย่างเทียบตลิ่ง (ซม.)">
        {examples.map((value) => (
          <Button key={value} aria-pressed={value === stage && enteredCm === waterCm}
            aria-label={value === 0 ? "เสมอตลิ่ง" : (value < 0 ? "ต่ำกว่าตลิ่ง " : "ล้น ") + Math.abs(value) + " ซม."}
            onClick={() => change(withStage(input, value), true)}>
            {value > 0 ? "+" : ""}{value}
          </Button>
        ))}
      </div>
      <Button className="canal-import" disabled={!live}
        onClick={() => change({ ...input, ...live, source: "station" }, true)}>
        <Waves size={16} /> {live ? `ใช้ค่าจากสถานี ${meters(live.waterCm)} ม.` : loading ? "กำลังอ่านค่าจากสถานี" : "ค่าจากสถานีไม่พร้อม"}
      </Button>
      {source === "station" && <p className="flood-hint">วัดเมื่อ {formatDate(measuredAt)} น.</p>}
      <p className="canal-rule">
        สมมติให้ความลึกบนถนนเท่ากับน้ำที่ล้นตลิ่ง
        <strong>น้ำบนถนนเมื่อจบ {cm(route.targetMm)} ซม.{route.capped && " (ถึงค่าสูงสุด)"}</strong>
      </p>
    </>
  );
}

function StreetControls({ input, draft, edit, change: run, route }) {
  const { riseMm, roadMm: streetDepthMm } = input;
  const change = (mm, animate = true) => run({ ...input, roadMm: mm }, animate);
  const exitThresholdMm = route.exitCrestMm - FRONT_GATE.roadMm;
  const enteredMm = draft === null ? streetDepthMm : parseStreetMm(draft);
  const pending = enteredMm !== streetDepthMm;
  // Preserve the original A + 10 cm demonstration, raising the water only
  // when a custom exit crest requires more. Never label a dry inlet as wet.
  const higher = Math.max(riseMm, exitThresholdMm);
  const bothMm = higher >= MAX_STREET_MM ? null
    : Math.min(MAX_STREET_MM, Math.max(riseMm + 100, higher + 10));
  const presets = [
    [0, "ถนนแห้ง"], [bothMm, "ล้น A และ B"],
    [riseMm, "เสมอสัน A"], [riseMm + 10, "ล้น A 1 ซม."],
    [exitThresholdMm, "เสมอสัน B"], [exitThresholdMm + 10, "ล้น B 1 ซม."],
  ];

  return (
    <>
      <form onSubmit={(e) => { e.preventDefault(); if (enteredMm !== null) change(enteredMm); }} noValidate>
        <label htmlFor="street">ความลึกน้ำบนถนนหน้า A <span>(ซม.)</span></label>
        <div className="flood-input">
          <input id="street" type="number" inputMode="decimal" min="0" max="100" step="0.1"
            value={draft ?? cm(streetDepthMm)} onChange={(e) => edit(e.target.value)}
            aria-invalid={enteredMm === null} aria-describedby="street-note" />
          <Button type="submit" variant="primary" disabled={enteredMm === null}>จำลอง</Button>
        </div>
        <p id="street-note" className="flood-hint">
          {enteredMm === null ? <span role="alert">กรอก 0–100 ซม. ทศนิยมไม่เกิน 1 ตำแหน่ง</span>
            : pending ? "กดจำลองเพื่อใช้ค่าใหม่" : `A ล้นเมื่อเกิน ${cm(riseMm)} ซม. · B เมื่อเกิน ${cm(exitThresholdMm)} ซม.`}
        </p>
      </form>
      <input className="flood-slider" aria-label="ปรับความลึกน้ำหน้าประตู A" type="range" min="0"
        max={MAX_STREET_MM} step="1" value={streetDepthMm} aria-valuetext={cm(streetDepthMm) + " ซม."}
        onChange={(e) => change(e.target.valueAsNumber, false)} />
      <div className="flood-presets gate-presets">
        {presets.map(([value, label]) => (
          <Button key={label} aria-pressed={streetDepthMm === value && !pending}
            disabled={value === null || value > MAX_STREET_MM} onClick={() => change(value)}>{label}</Button>
        ))}
      </div>
      {bothMm === null && <p className="flood-hint">สันที่ตั้งไว้สูงเกินกว่าจะล้นทั้งสองประตูในช่วงจำลอง 0–100 ซม.</p>}
    </>
  );
}

export function RouteControls({ input, setInput, change, live, loading, route }) {
  const [field, setField] = useState(null);
  const draft = field?.input === input ? field.draft : null;
  const edit = (value) => {
    setInput(input);
    setField({ input, draft: value });
  };
  const props = { input, draft, edit, change, route };
  return (
    <>
      <div className="route-modes" role="group" aria-label="เลือกข้อมูลตั้งต้น">
        <Button aria-pressed={!route.direct} onClick={() => change({ ...input, roadMm: null }, false)}>เริ่มจากคลอง</Button>
        <Button aria-pressed={route.direct} onClick={() => change({ ...input, roadMm: route.targetMm }, false)}>กำหนดน้ำบนถนน</Button>
      </div>
      {route.direct ? <StreetControls {...props} /> : <CanalControls {...props} live={live} loading={loading} />}
    </>
  );
}
