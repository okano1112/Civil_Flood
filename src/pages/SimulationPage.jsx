import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ArrowRight, FileJson, RotateCcw } from "lucide-react";
import { useDashboard } from "@/data/dashboard";
import { GateLab } from "@/simulation/GateLab";
import { SPOTS } from "@/simulation/campusSurvey";
import { canalSample, initialInput, withStage } from "@/simulation/canalRoute";
import "./simulation.css";
import { PageHeading, Panel } from "@/components/Monitoring";
import { Button } from "@/components/ui/button";
import {
  SENSOR_RANGE, SIMULATION_API_PATH, STAGE_RANGE, parseSimulationCm, simulationStartStage,
} from "@/simulation/model";
import { SavedCasesPanel } from "@/simulation/SavedCasesPanel";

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
  const [searchParams, setSearchParams] = useSearchParams();
  const { snapshot, query } = useDashboard();
  const live = canalSample(snapshot?.water);
  const [override, setOverride] = useState(null);
  const [session, setSession] = useState(0);
  const [sensor, setSensor] = useState(() => parseSimulationCm(searchParams.get("sensor"), SENSOR_RANGE) ?? SENSOR_RANGE.initial);
  const linkStage = searchParams.has("stage") ? simulationStartStage(searchParams.get("stage")) : null;
  // Follow the dashboard until the presenter starts editing, playing or seeking.
  const input = override ?? initialInput(live, linkStage);
  const stage = input.waterCm - input.bankCm;
  const canSave = input.roadMm === null && stage >= STAGE_RANGE.min && stage <= STAGE_RANGE.max;
  const apiUrl = `${SIMULATION_API_PATH}?${new URLSearchParams({ stage, sensor })}`;

  function reset() {
    const params = new URLSearchParams(searchParams);
    params.delete("stage");
    params.delete("sensor");
    setSearchParams(params, { replace: true });
    setOverride(null);
    setSensor(SENSOR_RANGE.initial);
    setSession((version) => version + 1);
  }

  return (
    <div className="page-stack simulation-page">
      <PageHeading title="จำลองน้ำท่วม SPU" action={
        <div className="simulation-actions">
          <Button onClick={reset}><RotateCcw size={16} /> คืนค่าเริ่มต้น</Button>
          <Link to="/water" className="text-link">ดูข้อมูลจริง <ArrowRight size={17} /></Link>
        </div>
      }>
        สำหรับสาธิตและทดสอบ · ไม่เปลี่ยนข้อมูลจริงหรือส่ง LINE
      </PageHeading>
      <GateLab key={session} input={input} setInput={setOverride} live={live} loading={query.isPending} />
      <details className="panel flood-more" open={searchParams.has("stage") || searchParams.has("sensor")}>
        <summary>เซนเซอร์ทดสอบและกรณีที่บันทึก</summary>
        <p className="body-text">{canSave
          ? `บันทึกค่าคลองเทียบตลิ่ง ${stage > 0 ? "+" : ""}${stage} ซม. และค่าเซนเซอร์เท่านั้น ไม่รวมค่าสันประตูหรือผลการไหล`
          : "เลือกโหมดคลองและระดับเทียบตลิ่ง −40 ถึง +40 ซม. เพื่อบันทึกหรือเปิด JSON ยังเปิดกรณีเดิมได้"}</p>
        <div className="simulation-grid">
          <SavedCasesPanel stage={stage} sensor={sensor} canSave={canSave} onRestore={({ stageCm, sensorCm }) => {
            setOverride({ ...withStage(input, stageCm, "saved"), animate: true });
            setSensor(sensorCm);
            document.querySelector(".flood-lab")?.scrollIntoView({ block: "start" });
          }} />
          <Panel title="ทดสอบเซนเซอร์แยก">
            <CampusDepth depth={sensor} />
            <div className="slider-field sensor-field">
              <label htmlFor="sensor">ความลึกน้ำที่จุดวัดสมมติใน SPU</label>
              <input id="sensor" type="range" min={SENSOR_RANGE.min} max={SENSOR_RANGE.max} step="1" value={sensor}
                onChange={(event) => setSensor(event.target.valueAsNumber)} aria-valuetext={sensor + " เซนติเมตร"} aria-describedby="sensor-note" />
              <p className="small-text" id="sensor-note">ค่านี้ใช้ทดสอบเซนเซอร์แยกจากภาพน้ำท่วมด้านบน</p>
            </div>
            {canSave && <a className="button" href={apiUrl} target="_blank" rel="noopener" aria-label="เปิดผล JSON ในแท็บใหม่">
              <FileJson size={16} aria-hidden="true" /> เปิดผล JSON
            </a>}
          </Panel>
        </div>
      </details>
      <details className="panel flood-more">
        <summary>วิธีอ่านผลและข้อจำกัด</summary>
        <p className="body-text">ใช้ระดับน้ำและตลิ่งจากแหล่งเดียวกับหน้าคลองบางบัว หรือกรอกค่าทดสอบแล้วกด “จำลอง” เมื่อเริ่มเล่น ระบบเก็บค่าชุดนั้นไว้จนกว่าจะเปลี่ยนเอง กด “ใช้ค่าจากสถานี” เพื่อนำค่าล่าสุดมาทดสอบอีกครั้ง</p>
        <p className="body-text">น้ำที่สูงกว่าตลิ่ง 1 ซม. ให้ถนนพหลโยธินหน้า A มีน้ำลึก 1 ซม. สูงสุด 100 ซม. เป็นสมมติฐานเพื่อทดสอบเว็บ ยังไม่มีข้อมูลยืนยันความสัมพันธ์นี้ ภาพแสดงการไล่ระดับไปยังค่าที่เลือก ไม่ใช่ประวัติการวัด</p>
        <p className="body-text">เลือก “กำหนดน้ำบนถนน” เพื่อข้ามการคำนวณจากคลอง ใช้ความลึกที่ถนนหน้า A โดยสมมติให้ผิวน้ำภายนอกสูงเท่ากันทั้งสองฝั่ง น้ำเข้าทาง A ข้างอาคาร 2 และ B ฝั่งทางออกอีกด้านของสระเท่านั้น</p>
        <p className="body-text">ค่าเริ่มต้นใช้ระดับปาก A 1.269 ม. และ B 1.323 ม. แทนสันชั่วคราว เมื่อวัดจากพื้นถนนหน้า A ที่ 1.021 ม. น้ำต้องลึกเกิน 24.8 และ 30.2 ซม. ตามลำดับจึงผ่านได้ ถ้าวัดจากพื้นถนนหน้า B ที่ 1.022 ม. สัน B จะสูง 30.1 ซม.</p>
        <p className="body-text">กด “เล่นสาธิต” เพื่อลองเหตุการณ์คลองล้น 40 ซม. เส้นทางจาก A ผ่านถนนด้านใน 0.907 ม. ส่วน B ผ่านจุด 1.208 ม. น้ำด้านในอาจมาถึงอีกประตูก่อนที่ประตูนั้นจะล้น ระบบนับพื้นที่และปริมาตรส่วนที่ซ้อนกันครั้งเดียว</p>
        <p className="body-text">เลื่อนแถบเหนือผังเพื่อดูแต่ละช่วง เลือกอาคารเพื่อเทียบผิวน้ำข้างอาคารกับพื้นชั้น 1 การสูงกว่าพื้นยังไม่ได้ยืนยันว่ามีน้ำในอาคาร</p>
        <p className="body-text">กดมุมผังเพื่อดูถนนที่อาคารบังอยู่ หรือกดขยายประตูแล้วเลือกขยายสระเพื่อดูทางเลียบสระน้ำพุ รูปทรงและความสูงอาคารเป็นภาพจำลอง เลข 8 และ 12 อ้างอิงผังเดิมของมหาวิทยาลัย</p>
        <p className="body-text">ระบบประมาณระดับพื้นระหว่างจุดวัด {SPOTS.length} จุดในแปลน โดยอ่านค่าเป็นเมตร ยังไม่ยืนยันว่าใช้หมุดเดียวกับสถานีคลอง พื้นที่และปริมาตรใช้เพื่อสาธิตเท่านั้น ไม่ใช้พยากรณ์น้ำท่วม</p>
      </details>
    </div>
  );
}
