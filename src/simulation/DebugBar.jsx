import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, ChevronDown, FlaskConical, RotateCcw, Send, SlidersHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useSceneRain } from "@/data/sceneRain";
import { formatNumber } from "@/lib/format";
import { useDebug } from "./DebugContext";
import { parseReading, sensors, siteRain } from "./debugData";

const site = { canalRain: "canal", riverRain: "river" };
const defaultSensor = { river: "river", rainfall: "hour1" };
const mirrored = ["water", "river", "map", "history", "rainfall", "wind"];

export function ReadingEditor({ kind, selector }) {
  const { snapshot, input, samples, riverBank, apply, clear, dashboard, alerts } = useDebug();
  const rain = useSceneRain(site[kind], dashboard.now);
  const water = kind === "water";
  const level = water || kind === "river";
  const definition = sensors[kind];
  const { unit, digits, min, max, name } = definition;
  const step = digits === 2 ? "0.01" : "0.1";
  const current = level ? snapshot[kind]?.waterLevel : site[kind] ? rain.mm : siteRain(snapshot, kind)?.[kind];
  const base = water ? input.bankCm / 100 : riverBank;
  const manual = kind.startsWith("hour") ? samples.rainfall?.values[kind] !== undefined
    : water ? input.source !== "example" : !!samples[kind];
  const [draft, setDraft] = useState(null);
  const [bankDraft, setBankDraft] = useState(null);
  const text = draft ?? (Number.isFinite(current) ? current.toFixed(digits) : "");
  const bankText = bankDraft ?? base.toFixed(2);
  const reading = parseReading(kind, text);
  const bank = level ? parseReading(kind, bankText) : null;
  const badBank = level && bank === null;
  const invalid = reading === null || badBank;
  const blocked = water && (alerts.busy || alerts.loading);
  const id = "debug-" + kind;
  const hint = id + "-hint";
  const missingBank = level && (!Number.isFinite(snapshot[kind]?.bank) || (water && input.source === "example"));
  function submit(value) {
    apply(kind, value, bank);
    setDraft(null);
    setBankDraft(null);
  }

  return (
    <form className={selector ? "debug-quick" : "debug-field"} noValidate
      onSubmit={event => { event.preventDefault(); if (!invalid && !blocked) submit(reading); }}>
      {selector || <label htmlFor={id}>{name}
        <small>{manual ? "ค่าทดสอบ" : "ค่าเริ่มต้น"} · {formatNumber(current, digits)} {unit}</small>
      </label>}
      <div className="debug-numeric">
        <input id={id} aria-label={name} type="number" min={min} max={max} step={step}
          value={text} placeholder="ใส่ค่า" aria-invalid={draft !== null && reading === null} aria-describedby={hint}
          onChange={event => setDraft(event.target.value)} />
        <span>{unit}</span>
      </div>
      {!selector && level && <label className="debug-numeric">
        <span>ตลิ่ง</span>
        <input type="number" aria-label={"ตลิ่ง" + name} min={min} max={max} step={step}
          value={bankText} onChange={event => setBankDraft(event.target.value)} aria-invalid={badBank} aria-describedby={hint} />
        <span>ม.</span>
      </label>}
      <Button type="submit" variant="primary" disabled={invalid || blocked}>ใช้ค่า</Button>
      {!selector && <Button aria-label={"คืนค่าเริ่มต้น " + name} title="คืนค่าเริ่มต้น เฉพาะช่องนี้"
        disabled={!manual && draft === null && bankDraft === null} onClick={() => {
          clear(kind); setDraft(null); setBankDraft(null);
        }}><RotateCcw size={16} /> คืนค่า</Button>}
      {selector && level && <div className="debug-presets" role="group" aria-label="ระดับเทียบตลิ่ง">
        <span>เทียบตลิ่ง {base.toFixed(2)} ม.{missingBank && " (สมมติ)"}</span>
        {(water ? [0, 15, 25, 40, 55] : [0, 15, 25, 40]).map(cm => {
          const next = (Math.round(base * 100) + cm) / 100;
          return <Button key={cm} disabled={blocked || next < min || next > max} aria-pressed={current === next && draft === null}
            title={cm ? `ล้นตลิ่ง ${cm} ซม.` : "เสมอตลิ่ง"} onClick={() => submit(next)}>
            {cm ? "+" + cm : "เสมอ"}
          </Button>;
        })}
        <span>ซม.</span>
      </div>}
      {selector && !level && <span className="debug-note">ฝนสะสมตามช่วงเวลาที่เลือก</span>}
      <span id={hint} className="debug-error" role="alert">
        {invalid && (draft !== null || bankDraft !== null) && `กรอกค่า ${min} ถึง ${max} ${unit} ทศนิยมไม่เกิน ${digits} ตำแหน่ง`}
      </span>
    </form>
  );
}

function QuickInput({ section }) {
  const [kind, setKind] = useState(defaultSensor[section] ?? "water");
  return <ReadingEditor kind={kind} key={kind} selector={
    <select aria-label="เลือกเซนเซอร์ทดสอบ" value={kind} onChange={event => setKind(event.target.value)}>
      {Object.entries(sensors).map(([key, item]) => <option key={key} value={key}>{item.name}</option>)}
    </select>
  } />;
}

export function RoadSummary() {
  const { road } = useDebug();
  return <span>{road.direct ? "ตั้งค่าถนนเอง" : "ผลเมื่อจบ · ถนน"} {formatNumber(road.depth / 10, 1)} ซม.
    {road.capped && " (สูงสุด)"} · {road.gates.length ? "ผ่าน " + road.gates.join(", ") : road.depth > 0 ? "ยังไม่ผ่านประตู" : "ถนนแห้ง"}</span>;
}

export function DebugBar({ section }) {
  const { reset, alerts, road } = useDebug();
  const [expanded, setExpanded] = useState(() => section === "line" || !["history", "wind"].includes(section)
    && !window.matchMedia("(max-width: 40rem)").matches);
  const editable = section !== "sensors";

  return (
    <section aria-label="เครื่องมือ Debug" className="debug-bar">
      <div className="debug-head">
        <div className="debug-mode"><FlaskConical size={18} /> โหมดทดสอบ</div>
        <span className="debug-source">ใช้ข้อมูลจำลองเท่านั้น</span>
        <div className="debug-actions">
          {editable && <button type="button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
            <SlidersHorizontal size={16} /> ปรับค่า <ChevronDown size={14} />
          </button>}
          <button type="button" onClick={reset}><RotateCcw size={16} /> คืนค่าเริ่มต้น</button>
          <Link to={mirrored.includes(section) ? "/" + section : "/"}>ดูเว็บจริง <ArrowRight size={15} /></Link>
        </div>
      </div>
      {(alerts.enabled || alerts.busy || alerts.notice) && <div className="debug-line-state" role="status">
        {alerts.enabled && <Link to="/simulation/line">เปิดส่ง LINE จริงเมื่อค่าจำลองถึงเกณฑ์ · จัดการ</Link>}
        {alerts.busy ? "กำลังบันทึกและตรวจเกณฑ์…" : alerts.notice}
      </div>}
      {editable && expanded && <QuickInput section={section} />}
      {editable && <div className="debug-links" data-expanded={expanded}>
        <Link to="/simulation/campus" aria-label="ดูผังน้ำท่วม SPU">
          <RoadSummary /><ArrowRight size={15} />
        </Link>
        <span>{!road.direct && "สมมติความลึกเท่าส่วนล้นคลอง"}</span>
        <Link to="/simulation/sensors">ค่าเซนเซอร์</Link>
        {section !== "line" && <Link to="/simulation/line"><Send size={15} /> LINE API</Link>}
      </div>}
    </section>
  );
}
