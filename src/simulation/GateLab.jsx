import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { FlaskConical, Maximize, Minimize, Pause, Play, RotateCcw, StepBack, StepForward } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CanalRoadSection } from "./CanalRoadSection";
import { RouteControls } from "./RouteControls";
import { canalRoute, withStage } from "./canalRoute";
import { CampusScene } from "./CampusScene";
import { GateProfile } from "./GateProfile";
import { campusFlood, parseStreetMm } from "./campusFlood";
import { EXIT_GATE, EXIT_RISE_MM, FRONT_GATE, GATE_RISE_MM } from "./campusSurvey";

const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
function subscribe(listener) {
  motion.addEventListener("change", listener);
  return () => motion.removeEventListener("change", listener);
}
const reducedMotion = () => motion.matches;
const cm = (mm) => (mm / 10).toFixed(1);
const amount = new Intl.NumberFormat("th-TH", { maximumFractionDigits: 1 });

function phaseLabel({ direct, targetMm }, { waterCm, streetDepthMm }, bankCm, gates, progress) {
  if (gates.length) return (progress === 1 ? "น้ำเข้าทาง " : "น้ำไหลผ่าน ") + gates.join(" และ ");
  if (streetDepthMm > 0) return "ท่วมเฉพาะถนน";
  if (direct) return "ถนนแห้ง";
  if (waterCm > bankCm) return "น้ำล้นตลิ่งสู่ถนน";
  if (waterCm === bankCm) return "น้ำเสมอตลิ่ง";
  return progress < 1 && targetMm > 0 ? "น้ำในคลองสูงขึ้น" : "น้ำต่ำกว่าตลิ่ง";
}

function Playback({ route, phase, progress, playing, seek, toggle }) {
  const active = route.duration > 0;
  const previous = route.checkpoints.findLast((stop) => stop < progress);
  const next = route.checkpoints.find((stop) => stop > progress);
  return (
    <div className="campus-playback">
      <Button className="play-toggle" disabled={!active} onClick={toggle}>
        {playing ? <Pause size={16} /> : progress === 1 ? <RotateCcw size={16} /> : <Play size={16} />}
        {playing ? "หยุดภาพ" : progress === 1 ? "เล่นซ้ำ" : progress === 0 ? "เล่น" : "เล่นต่อ"}
      </Button>
      <Button className="icon-button" aria-label="ย้อนหนึ่งขั้น" title="ย้อนหนึ่งขั้น"
        disabled={!active || previous === undefined} onClick={() => seek(previous)}><StepBack size={17} /></Button>
      <input type="range" aria-label="ลำดับการไหลของน้ำจำลอง" aria-valuetext={phase + " " + Math.round(progress * 100) + "%"}
        disabled={!active} min="0" max="1000" value={Math.round(progress * 1000)}
        onChange={(e) => seek(e.target.valueAsNumber / 1000)} />
      <Button className="icon-button" aria-label="ไปขั้นถัดไป" title="ไปขั้นถัดไป"
        disabled={!active || next === undefined} onClick={() => seek(next)}><StepForward size={17} /></Button>
      <span role="status">{phase}</span>
    </div>
  );
}

function RouteTrace({ route, input, frame, outsideMm, live }) {
  const elevation = (mm) => (mm / 1000).toFixed(3);
  return (
    <details className="gate-calibration route-trace">
      <summary>ตรวจการคำนวณ</summary>
      <p className="flood-hint">GET /api/dashboard · {live
        ? `คลอง ${(live.waterCm / 100).toFixed(2)} ม. ตลิ่ง ${(live.bankCm / 100).toFixed(2)} ม.`
        : "ไม่มีค่าคลองสดที่ใช้ได้"}</p>
      <p><strong>{route.direct ? "ข้ามคลอง ใช้ความลึกถนนที่ตั้งไว้" : "ค่าจำลอง ณ ตำแหน่งที่เลื่อนแถบ"}</strong></p>
      {!route.direct && <p>คลอง {(frame.waterCm / 100).toFixed(2)} − ตลิ่ง {(input.bankCm / 100).toFixed(2)} ม.รทก.
        = {frame.waterCm - input.bankCm} ซม.</p>}
      <p>ถนนหน้า A ลึก {cm(frame.streetDepthMm)} จากเป้าหมาย {cm(route.targetMm)} ซม.</p>
      <p>ผิวน้ำในแบบ {elevation(FRONT_GATE.roadMm)} + {elevation(frame.streetDepthMm)} = {elevation(outsideMm)} ม.</p>
      {[["A", route.crestMm], ["B", route.exitCrestMm]].map(([label, crest]) => (
        <p key={label}>สัน {label} {elevation(crest)} ม. · {outsideMm > crest ? "ล้น" : outsideMm === crest ? "เสมอสัน" : "ยังขาด"}
          {outsideMm !== crest && " " + cm(Math.abs(outsideMm - crest)) + " ซม."}</p>
      ))}
    </details>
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

export function GateLab({ input, setInput, live, loading }) {
  const lab = useRef(null);
  const [expanded, setExpanded] = useState(false);
  const [demoRun, setDemoRun] = useState(0);
  const reduced = useSyncExternalStore(subscribe, reducedMotion);
  const route = useMemo(() => canalRoute(input), [input]);
  const { riseMm, exitRiseMm } = input;
  const { crestMm, exitCrestMm, duration, direct } = route;
  const [play, setPlay] = useState(null);
  const current = play?.input === input ? play : null;
  const playing = duration > 0 && (current?.playing ?? (!reduced && input.animate));
  const progress = current?.progress ?? (playing ? 0 : 1);
  const paused = !playing || reduced;
  const frame = route.frame(progress);
  const { streetDepthMm, campusProgress, roadProgress } = frame;
  const outsideMm = FRONT_GATE.roadMm + streetDepthMm;
  const scale = { min: FRONT_GATE.insideMm, max: Math.max(FRONT_GATE.insideMm + 500, crestMm, exitCrestMm, FRONT_GATE.roadMm + route.targetMm) };
  const model = useMemo(() => campusFlood(streetDepthMm, crestMm, exitCrestMm), [streetDepthMm, crestMm, exitCrestMm]);
  const flood = useMemo(() => ({ ...model.frame(campusProgress), roadProgress }), [model, campusProgress, roadProgress]);
  const overtopped = [model.headMm > 0 && "A", model.exitHeadMm > 0 && "B"].filter(Boolean);
  const phase = phaseLabel(route, frame, input.bankCm, overtopped, progress);
  const showGates = !direct && input.source === "demo" && campusProgress < 0.65;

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

  function change(next, animate) {
    setInput({ ...next, animate });
    if (animate) {
      const panel = lab.current;
      if (expanded) panel.scrollTop = 0;
      else if (panel.getBoundingClientRect().top < 0 || panel.querySelector(".campus-map").getBoundingClientRect().bottom > window.innerHeight) {
        panel.scrollIntoView({ block: "start", behavior: "instant" });
      }
    }
  }

  function seek(value, resume = false) {
    setInput(input);
    setPlay({ input, progress: value, playing: resume });
  }

  return (
    <section ref={lab} className="panel flood-lab" aria-label="แบบจำลองน้ำท่วม SPU">
      <header className="flood-lab-heading">
        <h2><FlaskConical size={19} /> {direct ? "ถนนพหลโยธิน → ประตู A และ B" : "คลองบางบัว → ถนนพหลโยธิน → SPU"}</h2>
        <Button className="canal-demo" variant="primary" onClick={() => {
          setDemoRun((run) => run + 1);
          change(withStage(input, 40, "demo"), true);
        }}>
          <Play size={17} /> เล่นสาธิต
        </Button>
        {document.fullscreenEnabled && (
          <Button className="flood-expand" onClick={() => expanded ? document.exitFullscreen() : lab.current.requestFullscreen()}>
            {expanded ? <Minimize size={17} /> : <Maximize size={17} />}
            {expanded ? "ออกจากเต็มจอ" : "เต็มจอ"}
          </Button>
        )}
      </header>
      <div className="flood-content">
        <div className="flood-visual">
          {!direct && <CanalRoadSection waterCm={frame.waterCm} bankCm={input.bankCm} streetDepthMm={streetDepthMm}
            roadProgress={roadProgress} paused={paused} />}
          <Playback route={route} progress={progress} playing={playing} phase={phase}
            seek={seek} toggle={() => seek(progress === 1 ? 0 : progress, !playing)} />
          <CampusScene key={demoRun} flood={flood} paused={paused} progress={campusProgress}
            suggestedFocus={showGates ? "gate" : null}>
            <div className="flood-legend">
              <span>ความลึกจำลอง</span><span>0</span><span className="flood-gradient" /><span>50+ ซม.</span>
              <span className="flood-point">จุดวัดบนพื้น</span>
            </div>
          </CampusScene>
        </div>
        <div className="flood-controls">
          <RouteControls input={input} setInput={setInput} change={change} live={live} loading={loading} route={route} />
          <div className="gate-profiles">
            <GateProfile name="A · ทางเข้า" gate={FRONT_GATE} crestMm={crestMm} outsideMm={outsideMm}
              insideDepthMm={flood.depthAt(FRONT_GATE.inside)} scale={scale} paused={paused} />
            <GateProfile name="B · ทางออก" gate={EXIT_GATE} crestMm={exitCrestMm} outsideMm={outsideMm}
              insideDepthMm={flood.depthAt(EXIT_GATE.inside)} scale={scale} paused={paused} />
          </div>
          <RouteTrace route={route} input={input} frame={frame} outsideMm={outsideMm} live={live} />
          <GateCalibration riseMm={riseMm} exitRiseMm={exitRiseMm}
            onApply={(a, b) => change({ ...input, riseMm: a, exitRiseMm: b }, true)} />
          <dl className="flood-results">
            <div><dt>พื้นที่ท่วมใน SPU</dt><dd>{amount.format(flood.area)} <small>ตร.ม.</small></dd></div>
            <div><dt>น้ำสะสมใน SPU</dt><dd>{amount.format(flood.volume)} <small>ลบ.ม.</small></dd></div>
          </dl>
        </div>
      </div>
      <p className="flood-limit">จำลองเพื่อทดสอบเว็บ · {riseMm === GATE_RISE_MM && exitRiseMm === EXIT_RISE_MM
        ? "ใช้ระดับปากประตูในแบบแทนสันที่ยังไม่ได้วัดยืนยัน" : "ใช้ค่าสันที่ปรับเอง"} ภาพแสดงลำดับการไหลโดยไม่คิดการระบายน้ำหรือเวลาจริง</p>
    </section>
  );
}
