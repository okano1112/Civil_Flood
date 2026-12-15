import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { FlaskConical, Maximize, Minimize, Pause, Play, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CampusScene } from "./CampusScene";
import { GateProfile } from "./GateProfile";
import { campusFlood, parseStreetMm } from "./campusFlood";
import { FRONT_GATE, GATE_RISE_MM, MAX_STREET_MM } from "./campusSurvey";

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
        {playing ? "หยุดภาพ" : progress === 1 ? "เล่นซ้ำ" : "เล่นต่อ"}
      </Button>
      <input type="range" aria-label="ลำดับการไหลของน้ำจำลอง" aria-valuetext={Math.round(progress * 100) + "%"}
        disabled={!active} min="0" max="1000" value={Math.round(progress * 1000)}
        onChange={(e) => seek(e.target.valueAsNumber / 1000)} />
      <span>{!active ? "รอน้ำล้น" : progress === 1 ? "ระดับคงที่" : playing ? "กำลังสะสม" : "หยุดชั่วคราว"}</span>
    </div>
  );
}

export function GateLab({ input, setInput }) {
  const lab = useRef(null);
  const [expanded, setExpanded] = useState(false);
  const [edit, setEdit] = useState(null);
  const { draft = null, riseDraft = null } = edit?.input === input ? edit : {};
  const reduced = useSyncExternalStore(subscribe, reducedMotion);
  const { streetDepthMm, riseMm } = input;
  const crestMm = FRONT_GATE.roadMm + riseMm;
  const model = useMemo(() => campusFlood(streetDepthMm, crestMm), [streetDepthMm, crestMm]);
  const active = model.headMm > 0;
  const [play, setPlay] = useState(null);
  const current = play?.input === input ? play : null;
  const playing = active && (current?.playing ?? (!reduced && input.animate));
  const progress = !active ? 0 : current?.progress ?? (playing ? 0 : 1);
  const flood = useMemo(() => model.frame(progress), [model, progress]);
  const enteredMm = draft === null ? streetDepthMm : parseStreetMm(draft);
  const enteredRiseMm = riseDraft === null ? riseMm : parseStreetMm(riseDraft);
  const pending = enteredMm !== streetDepthMm;
  const presets = [
    [0, "ถนนแห้ง"], [riseMm, "เสมอสัน"],
    [riseMm + 10, "ล้น 1 ซม."], [riseMm + 100, "ล้น 10 ซม."],
  ];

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
        const delta = Math.min(100, now - last) / 7800;
        last = now;
        setPlay((prev) => {
          const next = Math.min(1, (prev?.input === input ? prev.progress : 0) + delta);
          return { input, progress: next, playing: next < 1 };
        });
      }
      frame = requestAnimationFrame(tick);
    }
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [input, playing]);

  function change(mm, rise = riseMm, animate = true) {
    setInput({ streetDepthMm: mm, riseMm: rise, animate });
  }

  return (
    <section ref={lab} className="panel flood-lab" aria-label="แบบจำลองน้ำท่วม SPU">
      <header className="flood-lab-heading">
        <h2><FlaskConical size={19} /> ประตูหน้า · อาคาร 2</h2>
        <span className="flood-stage" role="status" data-wet={active}>
          {streetDepthMm === 0 ? "ถนนแห้ง" : active ? "น้ำผ่านประตู" : model.headMm === 0 ? "เสมอสัน ยังไม่ล้น" : "ยังไม่ล้นสัน"} · {streetDepthMm === 0 ? "พื้นถนน" : "ผิวน้ำหน้าประตู"} {((FRONT_GATE.roadMm + streetDepthMm) / 1000).toFixed(3)} ม.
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
          <CampusScene flood={flood} paused={!playing || reduced} progress={progress}>
            <div className="flood-legend">
              <span>ความลึกจำลอง</span><span>0</span><span className="flood-gradient" /><span>50+ ซม.</span>
              <span className="flood-point">จุดวัดบนพื้น</span>
            </div>
            <Playback active={active} progress={progress} playing={playing}
              seek={(value) => setPlay({ input, progress: value, playing: false })}
              toggle={() => setPlay({ input, progress: progress === 1 ? 0 : progress, playing: !playing })} />
          </CampusScene>
        </div>
        <div className="flood-controls">
          <form onSubmit={(e) => { e.preventDefault(); if (enteredMm !== null) change(enteredMm); }} noValidate>
            <label htmlFor="street">ความลึกน้ำบนถนนหน้าประตู <span>(ซม.)</span></label>
            <div className="flood-input">
              <input id="street" type="number" inputMode="decimal" min="0" max="100" step="0.1"
                value={draft ?? cm(streetDepthMm)} onChange={(e) => setEdit({ input, draft: e.target.value, riseDraft })}
                aria-invalid={enteredMm === null} aria-describedby="street-note" />
              <Button type="submit" variant="primary" disabled={enteredMm === null}>จำลอง</Button>
            </div>
            <p id="street-note" className="flood-hint">
              {enteredMm === null ? <span role="alert">กรอก 0–100 ซม. ทศนิยมไม่เกิน 1 ตำแหน่ง</span>
                : pending ? "กดจำลองเพื่อใช้ค่าใหม่" : `น้ำเริ่มเข้าประตูเมื่อสูงเกิน ${cm(riseMm)} ซม.`}
            </p>
          </form>
          <input className="flood-slider" aria-label="ปรับความลึกน้ำหน้าประตู" type="range" min="0"
            max={MAX_STREET_MM} step="1" value={streetDepthMm} aria-valuetext={cm(streetDepthMm) + " ซม."}
            onChange={(e) => change(e.target.valueAsNumber, riseMm, false)} />
          <div className="flood-presets">
            {presets.map(([value, label]) => (
              <Button key={label} aria-pressed={streetDepthMm === value && !pending}
                disabled={value > MAX_STREET_MM} onClick={() => change(value)}>{label}</Button>
            ))}
          </div>
          <GateProfile streetDepthMm={streetDepthMm} crestMm={crestMm}
            insideDepthMm={flood.depthAt(FRONT_GATE.inside)} paused={!playing || reduced} />
          <details className="gate-calibration">
            <summary>ปรับความสูงสันหลังเต่า</summary>
            <form onSubmit={(e) => { e.preventDefault(); if (enteredRiseMm !== null) change(streetDepthMm, enteredRiseMm); }} noValidate>
              <label htmlFor="rise">ความสูงจากถนนหน้าประตู (ซม.)</label>
              <div className="flood-input">
                <input id="rise" type="number" inputMode="decimal" min="0" max="100" step="0.1"
                  value={riseDraft ?? cm(riseMm)} onChange={(e) => setEdit({ input, draft, riseDraft: e.target.value })}
                  aria-invalid={enteredRiseMm === null} aria-describedby="rise-note" />
                <Button type="submit" disabled={enteredRiseMm === null}>ใช้ค่านี้</Button>
              </div>
              <p className="flood-hint" id="rise-note">{enteredRiseMm === null ?
                <span role="alert">กรอก 0–100 ซม. ทศนิยมไม่เกิน 1 ตำแหน่ง</span> : "ใช้เฉพาะหน้านี้ เมื่อโหลดใหม่จะกลับไปใช้ค่าจากแบบ"}</p>
              <Button onClick={() => change(streetDepthMm, GATE_RISE_MM)}><RotateCcw size={16} /> คืนค่า {cm(GATE_RISE_MM)} ซม.</Button>
            </form>
          </details>
          <dl className="flood-results">
            <div><dt>พื้นที่มีน้ำโดยประมาณ</dt><dd>{amount.format(flood.area)} <small>ตร.ม.</small></dd></div>
            <div><dt>น้ำสะสมโดยประมาณ</dt><dd>{amount.format(flood.volume)} <small>ลบ.ม.</small></dd></div>
          </dl>
        </div>
      </div>
      <p className="flood-limit">{riseMm === GATE_RISE_MM ? "ใช้จุดปากประตู 1.269 ม. ในแบบ SPU แทนยอดสันที่ยังไม่ได้ยืนยัน" : "ใช้สันที่ปรับเองแทนจุดปากประตู 1.269 ม. ในแบบ SPU"}{" "}
        ภาพแสดงลำดับการไหลเมื่อมีน้ำเติมต่อเนื่องจนระดับคงที่ ยังไม่คิดการระบายน้ำหรือเวลาจริง</p>
    </section>
  );
}
