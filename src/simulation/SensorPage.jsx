import { Link, useNavigate } from "react-router-dom";
import { ArrowRight, FileJson } from "lucide-react";
import { PageHeading, Panel } from "@/components/Monitoring";
import { useDebug } from "./DebugContext";
import { ReadingEditor, RoadSummary } from "./DebugBar";
import { SENSOR_RANGE, SIMULATION_API_PATH, STAGE_RANGE } from "./model";
import { SavedCasesPanel } from "./SavedCasesPanel";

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

export default function SensorPage() {
  const { input, sensor, setSensor, restore } = useDebug();
  const navigate = useNavigate();
  const stage = input.waterCm - input.bankCm;
  const canSave = input.roadMm === null && stage >= STAGE_RANGE.min && stage <= STAGE_RANGE.max;
  const apiUrl = `${SIMULATION_API_PATH}?${new URLSearchParams({ stage, sensor })}`;
  return (
    <div className="page-stack">
      <PageHeading title="ค่าเซนเซอร์" action={<Link className="text-link" to="/simulation/line">ดูตัวอย่าง LINE <ArrowRight size={16} /></Link>}>
        กดใช้ค่าแยกแต่ละแถว ค่าทดสอบมีผลเฉพาะในโหมดนี้และไม่เขียนกลับไปยังอุปกรณ์
      </PageHeading>
      <Panel title="ระดับน้ำและตลิ่ง" action={<Link className="text-link" to="/simulation/campus">ปรับสันทางน้ำเข้า A–D</Link>}>
        <ReadingEditor kind="water" />
        <ReadingEditor kind="river" />
        <p className="panel-note">เมื่อไม่มีข้อมูลเปรียบเทียบ ใช้ตลิ่งตัวอย่างคลอง 0.80 ม. และแม่น้ำ 2.80 ม. เฉพาะการทดสอบ</p>
        <p className="panel-note">ใช้ส่วนที่คลองบางบัวล้นตลิ่งเพื่อจำลองน้ำบนถนน ผลจากแม่น้ำแสดงแยกกัน</p>
        <Link className="text-link" to="/simulation/campus"><RoadSummary /><ArrowRight size={16} /></Link>
      </Panel>
      <Panel title="ฝนใกล้สถานีและมหาวิทยาลัย">
        <p className="body-text">ฝน 5 นาทีใช้แสดงฝนในภาพคลองและแม่น้ำ ส่วนฝนรายชั่วโมงใช้ในตารางและหน้าภาพรวม</p>
        {["canalRain", "riverRain", "hour1", "hour3", "hour24"].map(kind => <ReadingEditor kind={kind} key={kind} />)}
      </Panel>
      <details className="panel flood-more">
        <summary>เซนเซอร์ทดสอบและกรณีที่บันทึก</summary>
        <p className="body-text">{canSave
          ? `บันทึกค่าคลองเทียบตลิ่ง ${stage > 0 ? "+" : ""}${stage} ซม. และค่าเซนเซอร์สมมติเท่านั้น ไม่รวมแม่น้ำ ฝน สันประตู หรือผลการไหล`
          : "เลือกใช้ค่าคลองและระดับเทียบตลิ่ง −40 ถึง +40 ซม. เพื่อบันทึกหรือเปิด JSON ยังเปิดกรณีเดิมได้"}</p>
        <div className="simulation-grid">
          <SavedCasesPanel stage={stage} sensor={sensor} canSave={canSave} onRestore={item => {
            restore(item);
            navigate("/simulation/campus");
          }} />
          <Panel title="ทดสอบเซนเซอร์แยก">
            <CampusDepth depth={sensor} />
            <div className="slider-field sensor-field">
              <label htmlFor="sensor">ความลึกน้ำที่จุดวัดสมมติใน SPU</label>
              <input id="sensor" type="range" min={SENSOR_RANGE.min} max={SENSOR_RANGE.max} step="1" value={sensor}
                onChange={(event) => setSensor(event.target.valueAsNumber)} aria-valuetext={sensor + " เซนติเมตร"} aria-describedby="sensor-note" />
              <p className="small-text" id="sensor-note">ค่านี้ใช้ทดสอบ API เดิมแยกจากความลึกบนผัง</p>
            </div>
            {canSave && <a className="button" href={apiUrl} target="_blank" rel="noopener" aria-label="เปิดผล JSON ในแท็บใหม่">
              <FileJson size={16} aria-hidden="true" /> เปิดผล JSON
            </a>}
          </Panel>
        </div>
      </details>

    </div>
  );
}
