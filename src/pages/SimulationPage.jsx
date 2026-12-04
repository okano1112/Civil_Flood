import { useId, useState } from "react";
import { FlaskConical, RotateCcw, Waves } from "lucide-react";
import { PageHeading, Panel } from "@/components/Monitoring";
import { Button } from "@/components/ui/button";
import { BANK_CM, SENSOR_RANGE, STAGE_RANGE, scenarioAt } from "@/simulation/model";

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

export default function SimulationPage() {
  const [stage, setStage] = useState(STAGE_RANGE.initial);
  const [sensor, setSensor] = useState(SENSOR_RANGE.initial);
  const scenario = scenarioAt(stage);
  const signedStage = stage > 0 ? "+" + stage : String(stage);

  function reset() {
    setStage(STAGE_RANGE.initial);
    setSensor(SENSOR_RANGE.initial);
  }

  return (
    <div className="page-stack">
      <PageHeading title="จำลองน้ำล้น">
        <FlaskConical size={18} aria-hidden="true" /> ทดลองปรับระดับน้ำเทียบขอบคลองสมมติ
      </PageHeading>
      <p className="simulation-banner"><FlaskConical size={19} aria-hidden="true" /><strong>สถานการณ์จำลอง</strong></p>
      <div className="simulation-grid">
        <Panel title="ภาพตัดขวางคลองสมมติ">
          <div className="simulation-status"><span className={`status-pill status-${scenario.tone}`} aria-live="polite">{scenario.label}</span></div>
          <SimulationCrossSection scenario={scenario} />
        </Panel>
        <Panel title="ปรับค่าในฉากจำลอง">
          <div className="slider-field">
            <label htmlFor="stage">ระดับน้ำเทียบขอบคลอง</label>
            <div className="slider-value"><output htmlFor="stage">{signedStage}</output> <span>ซม.</span></div>
            <input id="stage" type="range" min={STAGE_RANGE.min} max={STAGE_RANGE.max} step="1" value={stage}
              onChange={(event) => setStage(event.target.valueAsNumber)} aria-valuetext={`${signedStage} เซนติเมตรเทียบขอบคลอง`} />
            <div className="slider-ticks" aria-hidden="true"><span>{STAGE_RANGE.min}</span><span>0</span><span>+{STAGE_RANGE.max}</span></div>
          </div>
          <div className="slider-field sensor-field">
            <label htmlFor="sensor">เซ็นเซอร์ SPU <span className="status-pill status-neutral">ค่าจำลอง</span></label>
            <div className="slider-value"><output htmlFor="sensor">{sensor}</output> <span>ซม.</span></div>
            <input id="sensor" type="range" min={SENSOR_RANGE.min} max={SENSOR_RANGE.max} step="1" value={sensor}
              onChange={(event) => setSensor(event.target.valueAsNumber)} aria-valuetext={`ความลึกสมมติ ${sensor} เซนติเมตร`} aria-describedby="sensor-note" />
            <p className="small-text" id="sensor-note">ความลึกน้ำที่จุดวัดสมมติใน SPU ปรับได้อิสระ</p>
          </div>
          <Button onClick={reset}><RotateCcw size={16} /> คืนค่าเริ่มต้น</Button>
        </Panel>
      </div>
      <Panel title="เงื่อนไขการแสดงน้ำล้น">
        <p className="body-text"><Waves size={19} aria-hidden="true" /> เมื่อระดับน้ำสมมติสูงกว่า 0 ซม. ภาพจะแสดงน้ำเหนือขอบคลอง ส่วนการประมาณความลึก เส้นทางไหล และเวลาที่น้ำถึงพื้นที่จริง ต้องใช้ข้อมูลสำรวจระดับและแบบจำลองการไหล</p>
      </Panel>
    </div>
  );
}
