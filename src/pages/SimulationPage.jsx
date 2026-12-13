import { useId, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { FileJson, FlaskConical, RotateCcw, Waves } from "lucide-react";
import { PageHeading, Panel } from "@/components/Monitoring";
import { Button } from "@/components/ui/button";
import {
  BANK_CM, SENSOR_RANGE, SIMULATION_API_PATH, STAGE_PRESETS, STAGE_RANGE,
  parseSimulationCm, scenarioAt, simulationStartStage,
} from "@/simulation/model";
import { SavedCasesPanel } from "@/simulation/SavedCasesPanel";

const signed = (value) => value > 0 ? "+" + value : String(value);

function SimulationCrossSection({ scenario }) {
  const clipId = useId();
  const waterY = 94 - scenario.deltaCm * 1.25;
  return (
    <figure className="scenario-figure">
      <svg viewBox="0 0 510 222" role="img" aria-label={`ภาพจำลองหน้าตัดคลอง ${scenario.label}`}>
        <rect x="0" y="0" width="510" height="222" rx="14" fill="#f1f6fa" />
        <defs>
          <clipPath id={clipId}>
            <path d="M0 0H510V94H350L308 181H202L160 94H0Z" />
          </clipPath>
        </defs>
        <path d="M0 94H160L202 181H308L350 94H510V222H0Z" fill="#dbe3e6" />
        <path d="M0 94H160L202 181H308L350 94H510" fill="none" stroke="#778a96" strokeWidth="2" />
        <g clipPath={`url(#${clipId})`}>
          <rect x="0" y={waterY} width="510" height="180" fill="#a6d7f3" />
          <path d={`M0 ${waterY}H510`} stroke="#146fab" strokeWidth="3" />
        </g>
        <path d="M151 94H359" stroke="#415d71" strokeDasharray="5 4" />
        <circle cx="160" cy="94" r="4" fill="#415d71" />
        <circle cx="350" cy="94" r="4" fill="#415d71" />
      </svg>
      <figcaption><span><i style={{ "--legend-color": "#146fab" }} /> ผิวน้ำสมมติ</span><span><i style={{ "--legend-color": "#415d71" }} /> ขอบคลองสมมติ {BANK_CM} ซม.</span></figcaption>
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

export default function SimulationPage() {
  const [searchParams] = useSearchParams();
  const [stage, setStage] = useState(() => simulationStartStage(searchParams.get("stage")));
  const [sensor, setSensor] = useState(() => parseSimulationCm(searchParams.get("sensor"), SENSOR_RANGE) ?? SENSOR_RANGE.initial);
  const apiUrl = `${SIMULATION_API_PATH}?${new URLSearchParams({ stage, sensor })}`;
  const scenario = scenarioAt(stage);
  const signedStage = signed(stage);
  const differenceLabel = scenario.overflow ? "สูงเหนือขอบคลอง" : scenario.deltaCm < 0 ? "ต่ำกว่าขอบคลอง" : "ส่วนต่าง";

  function applyCase({ stageCm, sensorCm }) {
    setStage(stageCm);
    setSensor(sensorCm);
  }

  function reset() {
    applyCase({ stageCm: STAGE_RANGE.initial, sensorCm: SENSOR_RANGE.initial });
  }

  return (
    <div className="page-stack">
      <PageHeading title="จำลองน้ำล้น">
        <FlaskConical size={18} aria-hidden="true" /> ทดลองปรับระดับน้ำเทียบขอบคลองสมมติ
      </PageHeading>
      <p className="simulation-banner"><FlaskConical size={19} aria-hidden="true" /><strong>สถานการณ์จำลองเพื่อการเรียนรู้</strong></p>
      <div className="simulation-grid">
        <Panel title="ภาพตัดขวางคลองสมมติ">
          <div className="simulation-status">
            <span className={`status-pill status-${scenario.tone}`} aria-live="polite">{scenario.label}</span>
            <span>{differenceLabel} <strong>{Math.abs(scenario.deltaCm)} ซม.</strong></span>
          </div>
          <SimulationCrossSection scenario={scenario} />
          <CampusDepth depth={sensor} />
        </Panel>
        <Panel title="ปรับค่าในฉากจำลอง">
          <fieldset className="range-options simulation-presets">
            <legend className="field">ตัวอย่างระดับน้ำในคลอง</legend>
            {STAGE_PRESETS.map(({ value, label }) => (
              <Button key={value} aria-pressed={stage === value} onClick={() => setStage(value)}>{label}</Button>
            ))}
          </fieldset>
          <div className="slider-field">
            <label htmlFor="stage">ระดับน้ำเทียบขอบคลอง</label>
            <div className="slider-value"><output htmlFor="stage">{signedStage}</output> <span>ซม.</span></div>
            <input id="stage" type="range" min={STAGE_RANGE.min} max={STAGE_RANGE.max} step="1" value={stage}
              onChange={(event) => setStage(event.target.valueAsNumber)} aria-valuetext={`${signedStage} เซนติเมตรเทียบขอบคลอง`} />
            <div className="slider-ticks" aria-hidden="true"><span>{STAGE_RANGE.min}</span><span>0</span><span>+{STAGE_RANGE.max}</span></div>
          </div>
          <div className="slider-field sensor-field">
            <label htmlFor="sensor">ความลึกน้ำที่จุดวัดสมมติใน SPU</label>
            <div className="slider-value"><output htmlFor="sensor">{sensor}</output> <span>ซม.</span></div>
            <input id="sensor" type="range" min={SENSOR_RANGE.min} max={SENSOR_RANGE.max} step="1" value={sensor}
              onChange={(event) => setSensor(event.target.valueAsNumber)} aria-valuetext={`ความลึกสมมติ ${sensor} เซนติเมตร`} aria-describedby="sensor-note" />
            <p className="small-text" id="sensor-note">ปรับแยกจากระดับน้ำในคลอง</p>
          </div>
          <div className="simulation-actions">
            <Button onClick={reset}><RotateCcw size={16} aria-hidden="true" /> คืนค่าเริ่มต้น</Button>
            <a className="button" href={apiUrl} target="_blank" rel="noopener" aria-label="เปิดผล JSON ในแท็บใหม่">
              <FileJson size={16} aria-hidden="true" /> เปิดผล JSON
            </a>
          </div>
        </Panel>
      </div>
      <SavedCasesPanel stage={stage} sensor={sensor} onRestore={applyCase} />
      <Panel title="สมมติฐานของแบบจำลอง">
        <p className="body-text"><Waves size={19} aria-hidden="true" /> ขอบคลองสมมติอยู่ที่ 0 ซม. และภาพจะแสดงน้ำล้นเมื่อระดับน้ำสูงกว่าขอบนี้ ความลึกที่จุดวัดใน SPU เป็นค่าที่ผู้ใช้กำหนดแยกกัน</p>
        <p className="body-text simulation-assumption">การประเมินพื้นที่น้ำท่วม เส้นทางไหล และเวลาที่น้ำถึงพื้นที่จริง ต้องใช้ข้อมูลสำรวจและแบบจำลองการไหลที่ผ่านการตรวจสอบ</p>
      </Panel>
    </div>
  );
}
