import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ArrowRight, FileJson, FlaskConical, Maximize, Minimize, RotateCcw, Waves } from "lucide-react";
import { useDashboard } from "@/data/dashboard";
import { CampusScene, stageLabel } from "@/simulation/CampusScene";
import { campusFlood, stationLevels, DEMO_BANK_CM, LEVEL_RANGE, parseLevelCm } from "@/simulation/campusFlood";
import "./simulation.css";
import { PageHeading, Panel } from "@/components/Monitoring";
import { Button } from "@/components/ui/button";
import {
  BANK_CM, SENSOR_RANGE, SIMULATION_API_PATH, STAGE_PRESETS, STAGE_RANGE,
  parseSimulationCm, scenarioAt, simulationStartStage,
} from "@/simulation/model";
import { CanalSection } from "@/components/CanalSection";
import { SavedCasesPanel } from "@/simulation/SavedCasesPanel";

const signed = (value) => value > 0 ? "+" + value : String(value);

function SimulationCrossSection({ scenario }) {
  const bankY = 170;
  const waterY = bankY - scenario.deltaCm * 1.6;
  const bank = `ตลิ่ง ${BANK_CM} ซม.`;
  const water = `น้ำ ${signed(scenario.deltaCm)} ซม.`;
  return (
    <figure className="scenario-figure">
      <svg viewBox="0 0 510 307" role="img" aria-label={`ภาพจำลองหน้าตัดคลอง ${scenario.label} · ${bank} · ${water}`}>
        <CanalSection left={0} right={510} top={0} bottom={307} bankY={bankY} bedY={278} waterY={waterY} inset={137} />
        <g transform={`translate(0 ${bankY})`}>
          <path d="M112 0H373" stroke="#303d31" strokeWidth="5" strokeDasharray="7 4" />
          <path d="M112 0H373" stroke="#e7f6b4" strokeWidth="2.4" strokeDasharray="7 4" />
          <rect x="9" y="-17" width="116" height="34" rx="7" fill="#234c3c" stroke="#e7f6b4" />
          <text x="67" y="0" dy=".32em" fontSize="18" textAnchor="middle" fontWeight="700" fill="#fff">{bank}</text>
        </g>
        <g transform={`translate(0 ${waterY})`}>
          <path d="M137 0H390" stroke="#094d67" strokeWidth="6" />
          <path d="M137 0H390" stroke="#8df3ff" strokeWidth="2.8" />
          <rect x="385" y="-17" width="116" height="34" rx="7" fill="#083d57" stroke="#8df3ff" />
          <text x="443" y="0" dy=".32em" fontSize="18" textAnchor="middle" fontWeight="700" fill="#fff">{water}</text>
        </g>
      </svg>
      <figcaption>ระดับน้ำจำลองเทียบกับขอบคลองที่กำหนดไว้ {BANK_CM} ซม.</figcaption>
    </figure>
  );
}

function CampusDepth({ depth }) {
  return (
    <div className="simulation-campus-depth">
      <div
        className="simulation-depth-gauge"
        role="meter"
        aria-label="ความลึกน้ำที่จุดวัดสมมติใน SPU"
        aria-valuemin={SENSOR_RANGE.min}
        aria-valuemax={SENSOR_RANGE.max}
        aria-valuenow={depth}
        aria-valuetext={`${depth} เซนติเมตร`}
      >
        <span style={{ height: `${depth / SENSOR_RANGE.max * 100}%` }} aria-hidden="true" />
      </div>
      <div>
        <h3>จุดวัดสมมติใน SPU</h3>
        <p><strong>{depth} ซม.</strong> <span className="small-text">ความลึกน้ำที่ตั้งไว้</span></p>
      </div>
    </div>
  );
}

const meters = (cm) => (cm / 100).toFixed(2);
const amount = new Intl.NumberFormat("th-TH", { maximumFractionDigits: 1 });
const examples = [...STAGE_PRESETS, { value: 40, label: "ล้น 40 ซม." }];

function FloodLab({ reference, live, stage, apply, reset, draft, setDraft }) {
  const lab = useRef(null);
  const [expanded, setExpanded] = useState(false);
  const [run, setRun] = useState(0);
  const flood = useMemo(() => campusFlood(stage), [stage]);
  const { bankCm, fromStation } = reference;
  const waterCm = bankCm + stage;
  const enteredCm = draft === null ? waterCm : parseLevelCm(draft);
  const canCopy = live && parseLevelCm(meters(live.waterCm)) !== null;
  const invalid = enteredCm === null;
  const pending = !invalid && enteredCm !== waterCm;

  useEffect(() => {
    const update = () => setExpanded(document.fullscreenElement === lab.current);
    document.addEventListener("fullscreenchange", update);
    return () => document.removeEventListener("fullscreenchange", update);
  }, []);

  function setLevel(cm, base = reference, replay = true) {
    if (replay) setRun((n) => n + 1);
    setDraft(null);
    apply(cm - base.bankCm, base);
  }

  return (
    <section ref={lab} className="panel flood-lab" aria-label="แบบจำลองน้ำท่วม SPU">
      <header className="flood-lab-heading">
        <h2><FlaskConical size={19} /> ภาพจำลอง · SPU บางเขน</h2>
        <span className="flood-stage" role="status" data-wet={stage > 0}>{stageLabel(stage)}</span>
        {document.fullscreenEnabled && (
          <Button className="flood-expand" onClick={() => expanded ? document.exitFullscreen() : lab.current.requestFullscreen()}>
            {expanded ? <Minimize size={17} /> : <Maximize size={17} />}
            {expanded ? "ออกจากเต็มจอ" : "เต็มจอ"}
          </Button>
        )}
      </header>
      <div className="flood-content">
        <div className="flood-visual">
          <CampusScene flood={flood} interactive run={run} />
          <div className="flood-legend">
            <span>ความลึกจำลอง</span><span>ตื้น</span><span className="flood-gradient" /><span>ลึก</span>
            <span className="flood-point">จุดวัดบนพื้น</span>
          </div>
        </div>
        <div className="flood-controls">
          <form onSubmit={(event) => { event.preventDefault(); if (!invalid) setLevel(enteredCm); }} noValidate>
            <label htmlFor="level">ระดับน้ำคลองบางบัว <span>(ม.รทก.)</span></label>
            <div className="flood-input">
              <input id="level" type="number" inputMode="decimal" min={LEVEL_RANGE.min} max={LEVEL_RANGE.max} step="0.01"
                value={draft ?? meters(waterCm)} onChange={(e) => setDraft(e.target.value)}
                aria-invalid={invalid} aria-describedby="level-note" />
              <Button type="submit" variant="primary" disabled={invalid}>จำลอง</Button>
            </div>
            <div id="level-note">
              {invalid ? <span role="alert">กรอก −2 ถึง 3 เมตร ทศนิยมไม่เกิน 2 ตำแหน่ง</span>
                : pending ? <span>กดจำลองเพื่อแทนค่า {meters(waterCm)} ม.รทก.</span>
                : <span>{fromStation ? "ตลิ่งอ้างอิงจากสถานี" : "ตลิ่งสมมติ"} {meters(bankCm)} ม.รทก.</span>}
            </div>
          </form>
          <input className="flood-slider" aria-label="ปรับระดับน้ำจำลอง" type="range" min={LEVEL_RANGE.min * 100}
            max={LEVEL_RANGE.max * 100} step="1" value={waterCm} aria-valuetext={meters(waterCm) + " ม.รทก."}
            onChange={(e) => setLevel(e.target.valueAsNumber, reference, false)} />
          <div className="flood-presets">
            {examples.map(({ value, label }) => (
              <Button key={value} aria-pressed={stage === value && !pending} onClick={() => setLevel(bankCm + value)}>
                {value === 15 ? "ล้น 15 ซม." : label}
              </Button>
            ))}
          </div>
          <div className="flood-sync">
            <Button disabled={!canCopy} onClick={() => setLevel(live.waterCm, { bankCm: live.bankCm, fromStation: true })}>
              <Waves size={16} /> {canCopy ? `ใช้ค่าจากสถานี ${meters(live.waterCm)} ม.` : "ค่าจากสถานีไม่พร้อม"}
            </Button>
            <Button className="icon-button" aria-label="คืนค่าเริ่มต้น" title="คืนค่าเริ่มต้น"
              onClick={() => { setDraft(null); reset(); }}><RotateCcw size={17} /></Button>
          </div>
          <dl className="flood-results" aria-live="polite">
            <div><dt>พื้นที่มีน้ำจำลอง</dt><dd>{amount.format(flood.area)} <small>ตร.ม.</small></dd></div>
            <div><dt>ปริมาตรน้ำขังจำลอง</dt><dd>{amount.format(flood.volume)} <small>ลบ.ม.</small></dd></div>
          </dl>
        </div>
      </div>
      <p className="flood-limit">ตัวเลขแสดงผลเมื่อสิ้นสุดการจำลอง ระดับพื้นและทางน้ำเข้าเป็นค่าที่สมมติขึ้น เวลาในภาพใช้เพื่อสาธิตเท่านั้น</p>
    </section>
  );
}

export default function SimulationPage() {
  const [searchParams] = useSearchParams();
  const { snapshot } = useDashboard();
  const live = stationLevels(snapshot?.water);
  const [override, setOverride] = useState(null);
  const [draft, setDraft] = useState(null);
  const [sensor, setSensor] = useState(() => parseSimulationCm(searchParams.get("sensor"), SENSOR_RANGE) ?? SENSOR_RANGE.initial);
  const stage = override?.stage ?? simulationStartStage(searchParams.get("stage"));
  const reference = override?.reference ?? { bankCm: live?.bankCm ?? DEMO_BANK_CM, fromStation: Boolean(live) };
  const fitsLegacyCase = stage >= STAGE_RANGE.min && stage <= STAGE_RANGE.max;
  const apiUrl = `${SIMULATION_API_PATH}?${new URLSearchParams({ stage, sensor })}`;

  function reset() {
    setOverride({ stage: STAGE_RANGE.initial, reference: { bankCm: live?.bankCm ?? DEMO_BANK_CM, fromStation: Boolean(live) } });
    setSensor(SENSOR_RANGE.initial);
  }

  return (
    <div className="page-stack simulation-page">
      <PageHeading title="จำลองน้ำท่วม SPU" action={<Link to="/water" className="text-link">ดูข้อมูลจริง <ArrowRight size={17} /></Link>}>
        สำหรับนำเสนอ · ไม่เปลี่ยนข้อมูลจริงหรือส่ง LINE
      </PageHeading>
      <FloodLab stage={stage} reference={reference} live={live} reset={reset} draft={draft} setDraft={setDraft}
        apply={(next, base) => setOverride({ stage: next, reference: base })} />
      <details className="panel flood-more">
        <summary>หน้าตัดคลอง เซนเซอร์ทดสอบ และบันทึกกรณี</summary>
        {fitsLegacyCase ? (
          <div className="page-stack">
            <div className="simulation-grid">
              <Panel title="หน้าตัดเทียบขอบคลอง">
                <SimulationCrossSection scenario={scenarioAt(stage)} />
              </Panel>
              <Panel title="ทดสอบเซนเซอร์แยก">
                <CampusDepth depth={sensor} />
                <div className="slider-field sensor-field">
                  <label htmlFor="sensor">ความลึกน้ำที่จุดวัดสมมติใน SPU</label>
                  <input id="sensor" type="range" min={SENSOR_RANGE.min} max={SENSOR_RANGE.max} step="1" value={sensor}
                    onChange={(event) => setSensor(event.target.valueAsNumber)} aria-valuetext={sensor + " เซนติเมตร"} aria-describedby="sensor-note" />
                  <p className="small-text" id="sensor-note">ค่านี้ใช้ทดสอบเซนเซอร์แยกจากภาพน้ำท่วมด้านบน</p>
                </div>
                <a className="button" href={apiUrl} target="_blank" rel="noopener" aria-label="เปิดผล JSON ในแท็บใหม่">
                  <FileJson size={16} aria-hidden="true" /> เปิดผล JSON
                </a>
              </Panel>
            </div>
            <SavedCasesPanel stage={stage} sensor={sensor} onRestore={({ stageCm, sensorCm }) => {
              setDraft(null);
              setOverride({ stage: stageCm, reference });
              setSensor(sensorCm);
            }} />
          </div>
        ) : <p className="body-text">หน้าตัดและการบันทึกกรณีรองรับระดับเทียบตลิ่ง −40 ถึง +40 ซม. เลือกค่าตัวอย่างเพื่อใช้งาน</p>}
      </details>
      <details className="panel flood-more">
        <summary>วิธีอ่านผลและข้อจำกัด</summary>
        <p className="body-text">เลือกระดับน้ำหรือกรอกค่าแล้วกดจำลอง ระบบหักระดับตลิ่งออกจากระดับน้ำคลอง เมื่อผลมากกว่าศูนย์ น้ำจะแผ่จากจุดเข้าไปตามช่องพื้นที่ต่ำที่เชื่อมถึงกัน โดยเว้นอาคารและบ่อเดิม แต่ละช่องสมมติให้มีพื้นที่ 1 ตร.ม. ปริมาตรน้ำขังเท่ากับผลรวมความลึกเป็นเมตรคูณพื้นที่แต่ละช่อง</p>
        <p className="body-text">แตะเลขอาคารหรือเลือกจากรายการเพื่อดูความลึกบนพื้นข้างอาคาร ภาพนี้ใช้ผังประกอบและภูมิประเทศสมมติ ยังไม่มีข้อมูลสำรวจระดับพื้น แนวป้องกัน หรือระบบระบายน้ำ จึงใช้พยากรณ์น้ำท่วมหรือเวลาที่น้ำจะมาถึงจริงไม่ได้</p>
      </details>
    </div>
  );
}
