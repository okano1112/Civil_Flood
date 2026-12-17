import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { FlaskConical, Maximize, Minimize, Pause, Play, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { canalRoute } from "./canalRoute";
import { CampusScene } from "./CampusScene";
import { GateProfile } from "./GateProfile";
import { campusFlood, parseStreetMm } from "./campusFlood";
import { EXIT_GATE, EXIT_RISE_MM, FRONT_GATE, GATE_RISE_MM, MAX_STREET_MM } from "./campusSurvey";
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
        <p className="flood-hint">วัดจากพื้นถนนหน้าประตูแต่ละจุดถึงยอดสัน ใช้เฉพาะการจำลอง</p>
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
  const route = useMemo(() => canalRoute(input), [input]);
  const { riseMm, exitRiseMm } = input;
  const { crestMm, exitCrestMm, duration, direct, targetMm } = route;
  const [play, setPlay] = useState(null);
  const current = play?.input === input ? play : null;
  const active = targetMm > 0;
  const playing = active && (current?.playing ?? (!reduced && input.animate));
  const progress = !active ? 0 : current?.progress ?? (playing ? 0 : 1);
  const paused = !playing || reduced;
  const { streetDepthMm, campusProgress, roadProgress } = route.frame(progress);
  const outsideMm = FRONT_GATE.roadMm + streetDepthMm;
  const scale = { min: FRONT_GATE.insideMm, max: Math.max(FRONT_GATE.insideMm + 500, crestMm, exitCrestMm, FRONT_GATE.roadMm + targetMm) };
  const model = useMemo(() => campusFlood(streetDepthMm, crestMm, exitCrestMm), [streetDepthMm, crestMm, exitCrestMm]);
  const flood = useMemo(() => ({ ...model.frame(campusProgress), roadProgress }), [model, campusProgress, roadProgress]);
  const overtopped = [model.headMm > 0 && "A", model.exitHeadMm > 0 && "B"].filter(Boolean);
  const exitThresholdMm = exitCrestMm - FRONT_GATE.roadMm;
  const enteredMm = draft === null ? targetMm : parseStreetMm(draft);
  const pending = enteredMm !== targetMm;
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
      else if (panel.getBoundingClientRect().top < 0 || panel.querySelector(".campus-map").getBoundingClientRect().bottom > window.innerHeight) {
        panel.scrollIntoView({ block: "start", behavior: "instant" });
      }
    }
  }

  return (
    <section ref={lab} className="panel flood-lab" aria-label="แบบจำลองน้ำท่วม SPU">
      <header className="flood-lab-heading">
        <h2><FlaskConical size={19} /> น้ำจากถนนพหลโยธิน · ประตู A และ B</h2>
        <span className="flood-stage" data-wet={streetDepthMm > 0}>
          <span role="status">{streetDepthMm === 0 ? "ถนนแห้ง" : overtopped.length ? "น้ำเข้าทาง " + overtopped.join(" และ ") : "ท่วมเฉพาะถนน"}</span>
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
          <CampusScene flood={flood} paused={paused} progress={campusProgress}>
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
                : pending ? "กดจำลองถนนเพื่อใช้ค่าใหม่" : `A ล้นเมื่อเกิน ${cm(riseMm)} ซม. · B เมื่อเกิน ${cm(exitThresholdMm)} ซม.`}
            </p>
          </form>
          <input className="flood-slider" aria-label="ปรับความลึกน้ำหน้าประตู A" type="range" min="0"
            max={MAX_STREET_MM} step="1" value={targetMm} aria-valuetext={cm(targetMm) + " ซม."}
            onChange={(e) => change({ roadMm: e.target.valueAsNumber }, false)} />
          <div className="flood-presets gate-presets">
            {presets.map(([value, label]) => (
              <Button key={label} aria-pressed={targetMm === value && !pending}
                disabled={value === null || value > MAX_STREET_MM} onClick={() => change({ roadMm: value })}>{label}</Button>
            ))}
          </div>
          {bothMm === null && <p className="flood-hint">สันที่ตั้งไว้สูงเกินกว่าจะล้นทั้งสองประตูในช่วงจำลอง 0–100 ซม.</p>}
          <div className="gate-profiles">
            <GateProfile name="A · ทางเข้า" gate={FRONT_GATE} crestMm={crestMm} outsideMm={outsideMm}
              insideDepthMm={flood.depthAt(FRONT_GATE.inside)} scale={scale} paused={paused} />
            <GateProfile name="B · ทางออก" gate={EXIT_GATE} crestMm={exitCrestMm} outsideMm={outsideMm}
              insideDepthMm={flood.depthAt(EXIT_GATE.inside)} scale={scale} paused={paused} />
          </div>
          <GateCalibration riseMm={riseMm} exitRiseMm={exitRiseMm}
            onApply={(a, b) => change({ riseMm: a, exitRiseMm: b })} />
          <dl className="flood-results">
            <div><dt>พื้นที่มีน้ำโดยประมาณ</dt><dd>{amount.format(flood.area)} <small>ตร.ม.</small></dd></div>
            <div><dt>น้ำสะสมโดยประมาณ</dt><dd>{amount.format(flood.volume)} <small>ลบ.ม.</small></dd></div>
          </dl>
        </div>
      </div>
      <p className="flood-limit">ความลึกถนนและน้ำในมหาวิทยาลัยเป็นค่าจำลอง สมมติผิวน้ำหน้าทั้งสองประตูเท่ากัน {riseMm === GATE_RISE_MM && exitRiseMm === EXIT_RISE_MM
        ? "ใช้จุดระดับในแบบแทนยอดสันที่ยังไม่ได้วัดยืนยัน" : "ใช้ค่าสันที่ปรับเอง"} ภาพแสดงลำดับการไหลโดยไม่คิดการระบายน้ำหรือเวลาจริง</p>
    </section>
  );
}
