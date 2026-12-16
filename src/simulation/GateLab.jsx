import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { FlaskConical, Maximize, Minimize, Pause, Play, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CampusScene } from "./CampusScene";
import { GateProfile } from "./GateProfile";
import { campusFlood, parseStreetMm } from "./campusFlood";
import { EXIT_GATE, EXIT_RISE_MM, FRONT_GATE, GATE_RISE_MM, MAX_STREET_MM } from "./campusSurvey";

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

function GateCalibration({ riseMm, exitRiseMm, onApply }) {
  const [draft, setDraft] = useState({});
  const a = draft.a ?? cm(riseMm);
  const b = draft.b ?? cm(exitRiseMm);
  const invalid = parseStreetMm(a) === null || parseStreetMm(b) === null;
  function apply(rise, exitRise) {
    setDraft({});
    onApply(rise, exitRise);
  }
  return (
    <details className="gate-calibration">
      <summary>ปรับความสูงสันประตู A และ B</summary>
      <form onSubmit={(e) => {
        e.preventDefault();
        if (!invalid) apply(parseStreetMm(a), parseStreetMm(b));
      }} noValidate>
        <p className="flood-hint">วัดจากพื้นถนนหน้าประตูแต่ละจุดถึงยอดสัน ใช้เฉพาะหน้านี้</p>
        <div className="gate-rises">
          {[["a", a, "rise"], ["b", b, "exit-rise"]].map(([key, value, id]) => (
            <div key={key}>
              <label htmlFor={id}>สัน {key.toUpperCase()} <span>(ซม.)</span></label>
              <input id={id} type="number" inputMode="decimal" min="0" max="100" step="0.1" value={value}
                onChange={(e) => setDraft({ ...draft, [key]: e.target.value })}
                aria-invalid={parseStreetMm(value) === null} aria-describedby="rise-note" />
            </div>
          ))}
        </div>
        <p className="flood-hint" id="rise-note">{invalid
          ? <span role="alert">กรอกทั้งสองค่า 0–100 ซม. ทศนิยมไม่เกิน 1 ตำแหน่ง</span>
          : "พื้นถนน A 1.021 ม. และ B 1.022 ม."}</p>
        <div className="flood-sync">
          <Button type="submit" variant="primary" disabled={invalid}>ใช้ค่าสัน</Button>
          <Button onClick={() => apply(GATE_RISE_MM, EXIT_RISE_MM)}><RotateCcw size={16} /> คืนค่าจากแบบ</Button>
        </div>
      </form>
    </details>
  );
}

export function GateLab({ input, setInput }) {
  const lab = useRef(null);
  const [expanded, setExpanded] = useState(false);
  const [edit, setEdit] = useState(null);
  const draft = edit?.input === input ? edit.draft : null;
  const reduced = useSyncExternalStore(subscribe, reducedMotion);
  const { streetDepthMm, riseMm, exitRiseMm } = input;
  const crestMm = FRONT_GATE.roadMm + riseMm;
  const exitCrestMm = EXIT_GATE.roadMm + exitRiseMm;
  const outsideMm = FRONT_GATE.roadMm + streetDepthMm;
  const exitThresholdMm = exitCrestMm - FRONT_GATE.roadMm;
  const scale = { min: FRONT_GATE.insideMm, max: Math.max(FRONT_GATE.insideMm + 500, crestMm, exitCrestMm, outsideMm) };
  const model = useMemo(() => campusFlood(streetDepthMm, crestMm, exitCrestMm), [streetDepthMm, crestMm, exitCrestMm]);
  const overtopped = [model.headMm > 0 && "A", model.exitHeadMm > 0 && "B"].filter(Boolean);
  const active = overtopped.length > 0;
  const [play, setPlay] = useState(null);
  const current = play?.input === input ? play : null;
  const playing = active && (current?.playing ?? (!reduced && input.animate));
  const progress = !active ? 0 : current?.progress ?? (playing ? 0 : 1);
  const flood = useMemo(() => model.frame(progress), [model, progress]);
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

  function change(mm, animate = true) {
    setInput({ ...input, streetDepthMm: mm, animate });
    // On a phone the presets sit below the map. Keep slider drags in place.
    if (animate && lab.current.querySelector(".campus-map").getBoundingClientRect().top < 0) {
      lab.current.scrollIntoView({ block: "start", behavior: "instant" });
    }
  }

  return (
    <section ref={lab} className="panel flood-lab" aria-label="แบบจำลองน้ำท่วม SPU">
      <header className="flood-lab-heading">
        <h2><FlaskConical size={19} /> น้ำจากถนนพหลโยธิน · ประตู A และ B</h2>
        <span className="flood-stage" role="status" data-wet={active}>
          {streetDepthMm === 0 ? "ถนนแห้ง" : active ? "น้ำเข้าทาง " + overtopped.join(" และ ") : "ยังไม่ล้นทั้งสองประตู"}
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
            <label htmlFor="street">ความลึกน้ำบนถนนหน้า A <span>(ซม.)</span></label>
            <div className="flood-input">
              <input id="street" type="number" inputMode="decimal" min="0" max="100" step="0.1"
                value={draft ?? cm(streetDepthMm)} onChange={(e) => setEdit({ input, draft: e.target.value })}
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
          <div className="gate-profiles">
            <GateProfile name="A · ทางเข้า" gate={FRONT_GATE} crestMm={crestMm} outsideMm={outsideMm}
              insideDepthMm={flood.depthAt(FRONT_GATE.inside)} scale={scale} paused={!playing || reduced} />
            <GateProfile name="B · ทางออก" gate={EXIT_GATE} crestMm={exitCrestMm} outsideMm={outsideMm}
              insideDepthMm={flood.depthAt(EXIT_GATE.inside)} scale={scale} paused={!playing || reduced} />
          </div>
          <GateCalibration riseMm={riseMm} exitRiseMm={exitRiseMm}
            onApply={(a, b) => setInput({ streetDepthMm, riseMm: a, exitRiseMm: b, animate: true })} />
          <dl className="flood-results">
            <div><dt>พื้นที่มีน้ำโดยประมาณ</dt><dd>{amount.format(flood.area)} <small>ตร.ม.</small></dd></div>
            <div><dt>น้ำสะสมโดยประมาณ</dt><dd>{amount.format(flood.volume)} <small>ลบ.ม.</small></dd></div>
          </dl>
        </div>
      </div>
      <p className="flood-limit">สมมติผิวน้ำหน้าทั้งสองประตูเท่ากัน {riseMm === GATE_RISE_MM && exitRiseMm === EXIT_RISE_MM
        ? "ใช้จุดระดับในแบบแทนยอดสันที่ยังไม่ได้วัดยืนยัน" : "ใช้ค่าสันที่ปรับเอง"} ภาพแสดงลำดับการไหลโดยไม่คิดการระบายน้ำหรือเวลาจริง</p>
    </section>
  );
}
