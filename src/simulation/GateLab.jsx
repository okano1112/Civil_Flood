// campus-3d-copy-paste:v1
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { FlaskConical, Maximize, Minimize, Pause, Play, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { canalRoute } from "./canalRoute";
import { CampusSimulationView as CampusScene } from "./CampusSimulationView.jsx";
import { GateProfile } from "./GateProfile";
import { campusFlood, parseStreetMm } from "./campusFlood";
import { FRONT_GATE, gateSettings, MAX_STREET_MM } from "./campusSurvey";
import "../pages/simulation.css";

const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
function subscribe(listener) {
  motion.addEventListener("change", listener);
  return () => motion.removeEventListener("change", listener);
}
const reducedMotion = () => motion.matches;
const cm = (mm) => (mm / 10).toFixed(1);
const amount = new Intl.NumberFormat("th-TH", { maximumFractionDigits: 1 });

function Playback({ active, progress, playing, seek, toggle }) {
  return (
    <div className="campus-playback">
      <Button disabled={!active} onClick={toggle}>
        {playing ? <Pause size={16} /> : progress === 1 ? <RotateCcw size={16} /> : <Play size={16} />}
        {playing ? "หยุดภาพ" : progress === 1 ? "เล่นซ้ำ" : progress === 0 ? "เล่น" : "เล่นต่อ"}
      </Button>
      <input type="range" aria-label="ลำดับการไหลของน้ำจำลอง" aria-valuetext={Math.round(progress * 100) + "%"}
        disabled={!active} min="0" max="1000" value={Math.round(progress * 1000)}
        onChange={(e) => seek(e.target.valueAsNumber / 1000)} />
      <span>{!active ? "ถนนแห้ง" : progress === 1 ? "ระดับคงที่" : playing ? "กำลังสะสม" : "หยุดชั่วคราว"}</span>
    </div>
  );
}

function GateCalibration({ gates, onApply }) {
  const [draft, setDraft] = useState({});
  const values = gates.map(g => ({ ...g, value: draft[g.field] ?? cm(g.riseMm) }));
  const invalid = values.some(g => parseStreetMm(g.value) === null);
  function apply(settings) {
    setDraft({});
    onApply(Object.fromEntries(settings.map(g => [g.field, g.riseMm])));
  }
  return (
    <details className="gate-calibration">
      <summary>ปรับสันทางน้ำเข้า A–D</summary>
      <form onSubmit={e => {
        e.preventDefault();
        if (!invalid) apply(values.map(g => ({ ...g, riseMm: parseStreetMm(g.value) })));
      }} noValidate>
        <p className="flood-hint" id="rise-note">ระบุความสูงสันเทียบพื้นถนนหน้า A (1.021 ม.) ยกเว้น B เทียบพื้นหน้า B (1.022 ม.)</p>
        <div className="gate-rises">
          {values.map(({ code, field, value }) => (
            <div key={field}>
              <label htmlFor={field}>สัน {code} <span>(ซม.)</span></label>
              <input id={field} type="number" inputMode="decimal" min="0" max="100" step="0.1" value={value}
                onChange={e => setDraft({ ...draft, [field]: e.target.value })}
                aria-invalid={parseStreetMm(value) === null} aria-describedby="rise-note" />
            </div>
          ))}
        </div>
        {invalid && <p className="flood-hint"><span role="alert">กรอก 0–100 ซม. ทศนิยมไม่เกิน 1 ตำแหน่ง</span></p>}
        <div className="flood-sync">
          <Button type="submit" variant="primary" disabled={invalid}>ใช้ค่าสัน</Button>
          <Button onClick={() => apply(gateSettings())}><RotateCcw size={16} /> คืนค่าจากแบบ</Button>
        </div>
      </form>
    </details>
  );
}

export function GateLab({ input, setInput, initialView = "2.5d" }) {
  const lab = useRef(null);
  const [expanded, setExpanded] = useState(false);
  const [edit, setEdit] = useState(null);
  const draft = edit?.input === input ? edit.draft : null;
  const reduced = useSyncExternalStore(subscribe, reducedMotion);
  const route = useMemo(() => canalRoute(input), [input]);
  const { gates } = route;
  const { crestMm, exitCrestMm, duration, direct, targetMm } = route;
  const [play, setPlay] = useState(null);
  const current = play?.input === input ? play : null;
  const active = targetMm > 0;
  const playing = active && (current?.playing ?? (!reduced && input.animate));
  const progress = !active ? 0 : current?.progress ?? (playing ? 0 : 1);
  const paused = !playing || reduced;
  const { streetDepthMm, campusProgress, roadProgress } = route.frame(progress);
  const outsideMm = FRONT_GATE.roadMm + streetDepthMm;
  const scale = { min: FRONT_GATE.insideMm, max: Math.max(...gates.map(g => Math.max(g.crestMm, g.site.insideMm)), FRONT_GATE.roadMm + targetMm) + 50 };
  const model = useMemo(() => campusFlood(streetDepthMm, crestMm, exitCrestMm, input), [streetDepthMm, crestMm, exitCrestMm, input]);
  const flood = useMemo(() => ({ ...model.frame(campusProgress), roadProgress }), [model, campusProgress, roadProgress]);
  const overtopped = model.gates.filter(g => g.active).map(g => g.code);
  const enteredMm = draft === null ? targetMm : parseStreetMm(draft);
  const pending = enteredMm !== targetMm;
  const highest = Math.max(...gates.map(g => g.thresholdMm));
  const allMm = highest >= MAX_STREET_MM ? null : Math.min(MAX_STREET_MM, highest + 50);
  const presets = [[0, "ถนนแห้ง"], [allMm, "ล้นทั้ง 4 จุด"],
    ...gates.flatMap(g => [[g.thresholdMm, "เสมอสัน " + g.code, g], [g.thresholdMm + 10, "ล้น " + g.code + " 1 ซม.", g]])];

  useEffect(() => {
    const update = () => setExpanded(document.fullscreenElement === lab.current);
    document.addEventListener("fullscreenchange", update);
    return () => document.removeEventListener("fullscreenchange", update);
  }, []);

  useEffect(() => {
    if (!playing) return;
    let frame;
    let last = performance.now();
    function tick(now) {
      if (now - last >= 50) {
        const delta = Math.min(100, now - last) / duration;
        last = now;
        setPlay((prev) => {
          if (prev?.input === input && !prev.playing) return prev;
          const next = Math.min(1, (prev?.input === input ? prev.progress : 0) + delta);
          return { input, progress: next, playing: next < 1 };
        });
      }
      frame = requestAnimationFrame(tick);
    }
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [input, playing, duration]);

  function change(update, animate = true) {
    setInput({ ...input, ...update, animate });
    if (animate) {
      const panel = lab.current;
      if (expanded) panel.scrollTop = 0;
      else if (panel.getBoundingClientRect().top < 0 || panel.querySelector(".campus-map, .campus3d-stage")?.getBoundingClientRect().bottom > window.innerHeight) {
        panel.scrollIntoView({ block: "start", behavior: "instant" });
      }
    }
  }

  return (
    <section ref={lab} className="panel flood-lab" aria-label="แบบจำลองน้ำท่วม SPU">
      <header className="flood-lab-heading">
        <h2><FlaskConical size={19} /> ทางน้ำเข้ามหาวิทยาลัย 4 จุด</h2>
        <span className="flood-stage" data-wet={streetDepthMm > 0}>
          <span role="status">{streetDepthMm === 0 ? "ถนนแห้ง" : overtopped.length ? "น้ำเข้าทาง " + overtopped.join(", ") : "ท่วมเฉพาะถนน"}</span>
          {streetDepthMm > 0 && ` · ผิวน้ำ ${(outsideMm / 1000).toFixed(3)} ม.`}
        </span>
        {document.fullscreenEnabled && (
          <Button className="flood-expand" onClick={() => expanded ? document.exitFullscreen() : lab.current.requestFullscreen()}>
            {expanded ? <Minimize size={17} /> : <Maximize size={17} />}
            {expanded ? "ออกจากเต็มจอ" : "เต็มจอ"}
          </Button>
        )}
      </header>
      <div className="flood-content">
        <div className="flood-visual">
          <CampusScene flood={flood} paused={paused} progress={campusProgress} initialView={initialView}>
            <div className="flood-legend">
              <span>ความลึกจำลอง</span><span>0</span><span className="flood-gradient" /><span>50+ ซม.</span>
              <span className="flood-point">จุดวัดบนพื้น</span>
            </div>
            <Playback active={active} progress={progress} playing={playing}
              seek={(value) => setPlay({ input, progress: value, playing: false })}
              toggle={() => setPlay({ input, progress: progress === 1 ? 0 : progress, playing: !playing })} />
          </CampusScene>
          <div className="gate-profiles">
            {gates.map(g => <GateProfile key={g.code} name={g.code + " · " + g.name} gate={g.site} enabled={g.enabled}
              crestMm={g.crestMm} outsideMm={outsideMm} insideDepthMm={flood.depthAt(g.site.inside)} scale={scale} paused={paused} />)}
          </div>
        </div>
        <div className="flood-controls">
          <div className="flood-source">
            {direct ? (
              <>
                <strong>กำหนดความลึกบนถนนเอง</strong>
                <Button onClick={() => change({ roadMm: null })}>
                  <RotateCcw size={16} /> กลับไปใช้ค่าคลอง
                </Button>
              </>
            ) : (
              <>
                <strong>{input.source === "station" ? "ใช้ค่าคลองจากสถานี" : "ใช้ค่าคลองจำลอง"}</strong>
                <span>สมมติให้น้ำบนถนนลึกเท่ากับส่วนที่ล้นตลิ่ง{route.capped && " จำกัดที่ 100 ซม."}</span>
              </>
            )}
          </div>
          <form onSubmit={(e) => { e.preventDefault(); if (enteredMm !== null) change({ roadMm: enteredMm }); }} noValidate>
            <label htmlFor="street">ความลึกน้ำบนถนนหน้า A <span>(ซม.)</span></label>
            <div className="flood-input">
              <input id="street" type="number" inputMode="decimal" min="0" max="100" step="0.1"
                value={draft ?? cm(targetMm)} onChange={(e) => setEdit({ input, draft: e.target.value })}
                aria-invalid={enteredMm === null} aria-describedby="street-note" />
              <Button type="submit" variant="primary" disabled={enteredMm === null}>จำลองถนน</Button>
            </div>
            <p id="street-note" className="flood-hint">
              {enteredMm === null ? <span role="alert">กรอก 0–100 ซม. ทศนิยมไม่เกิน 1 ตำแหน่ง</span>
                : pending ? "กดจำลองถนนเพื่อใช้ค่าใหม่" : "เลื่อนปรับน้ำบนถนนได้ตั้งแต่ 0 ถึง 100 ซม."}
            </p>
          </form>
          <input className="flood-slider" aria-label="ปรับความลึกน้ำหน้าประตู A" type="range" min="0"
            max={MAX_STREET_MM} step="1" value={targetMm} aria-valuetext={cm(targetMm) + " ซม."}
            onChange={(e) => change({ roadMm: e.target.valueAsNumber }, false)} />
          <fieldset className="gate-selection">
            <legend>เลือกทางน้ำเข้า</legend>
            {gates.map(g => <label key={g.code}>
              <input type="checkbox" checked={g.enabled} onChange={() => change({
                excluded: gates.filter(other => other === g ? g.enabled : !other.enabled).map(item => item.code)
              }, false)} />
              {g.code} · {g.name}
              <span>{g.enabled ? "เกิน " + cm(g.thresholdMm) + " ซม." : "ปิด"}</span>
            </label>)}
          </fieldset>
          <p className="flood-hint">เทียบความลึกที่ A โดยสมมติให้ซอยบางบัวหลังอาคาร 10 มีผิวน้ำเท่าถนนพหลโยธิน</p>
          <div className="flood-presets gate-presets">
            {presets.map(([value, label, gate]) => (
              <Button key={label} aria-pressed={targetMm === value && !pending && (gate ? gate.enabled : value === 0 || gates.every(g => g.enabled))}
                disabled={value === null || value > MAX_STREET_MM || gate?.enabled === false}
                onClick={() => change(!gate && value === allMm ? { roadMm: value, excluded: [] } : { roadMm: value })}>{label}</Button>
            ))}
          </div>
          {allMm === null && <p className="flood-hint">สันที่ตั้งไว้สูงเกินกว่าจะล้นทุกจุดในช่วงจำลอง 0–100 ซม.</p>}
          <GateCalibration gates={gates} onApply={change} />
          <dl className="flood-results">
            <div><dt>พื้นที่มีน้ำโดยประมาณ</dt><dd>{amount.format(flood.area)} <small>ตร.ม.</small></dd></div>
            <div><dt>น้ำสะสมโดยประมาณ</dt><dd>{amount.format(flood.volume)} <small>ลบ.ม.</small></dd></div>
          </dl>
        </div>
      </div>
      <p className="flood-limit">สันทางน้ำเข้าใช้{gates.some(g => g.crestMm !== g.site.crestMm) ? "ค่าที่ปรับเอง" : "จุดระดับถนนในแปลนแทนสันที่ยังไม่ได้วัดยืนยัน"} ภาพแสดงลำดับการไหลโดยไม่คิดการระบายน้ำหรือเวลาจริง การปิดจุดใดจะหยุดน้ำจากภายนอกที่จุดนั้น น้ำจากจุดอื่นยังไหลถึงด้านในได้</p>
    </section>
  );
}
