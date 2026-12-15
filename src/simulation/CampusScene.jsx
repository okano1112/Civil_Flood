import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { Pause, Play, RotateCcw, Waves } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatDate } from "@/lib/format";
import campusImage from "@/assets/spu-bangkhen-aerial.jpg";
import { CAMPUS, CAMPUS_POINTS, campusFlood, stationLevels } from "./campusFlood";
import "./campus-scene.css";

const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
function subscribe(listener) {
  motion.addEventListener("change", listener);
  return () => motion.removeEventListener("change", listener);
}
const reducedMotion = () => motion.matches;

function drawWater(ctx, pixels, flood, step, time) {
  const { cols, rows, reached, order, area, depth, maxStep } = flood;
  const data = pixels.data;
  for (let k = 0; k < area; k++) {
    const i = order[k];
    const behind = step - reached[i];
    if (behind < 0) break;
    const x = i % cols;
    const y = Math.floor(i / cols);
    const shade = Math.min(1, depth[i] / 30);
    const phase = time * 0.002;
    const crest = Math.sin(reached[i] * 0.55 - phase + Math.sin(x / 4) + Math.cos(y / 5));
    const chop = Math.sin(y * 2.4 + Math.sin(x * 0.72 + y) - phase) * Math.cos(x * 0.37 + phase);
    const edge = !reached[i - 1] || !reached[i + 1] || !reached[i - cols] || !reached[i + cols];
    const front = step < maxStep && behind < 2 + chop;
    const foam = front ? 168 : edge ? 80 : 0;
    const glint = Math.max(0, crest + chop - 1.25) * 175 + 10 * chop;
    data[4 * i] = 4 + glint + foam;
    data[4 * i + 1] = 205 - 111 * shade + glint + foam;
    data[4 * i + 2] = 249 - 34 * shade + glint;
    data[4 * i + 3] = 180 + 34 * shade + foam;
  }
  ctx.putImageData(pixels, 0, 0, 0, 0, cols, rows);
}

// The animation's clock is purely for presentation. Repainting cannot change the result.
function WaterLayer({ flood, paused, reduced }) {
  const canvas = useRef(null);
  const elapsed = useRef(0);
  useEffect(() => {
    const ctx = canvas.current.getContext("2d");
    if (!ctx) return;
    const pixels = ctx.createImageData(flood.cols, flood.rows);
    const duration = Math.min(5200, 900 + flood.maxStep * 13);
    let frame;
    let last = performance.now();
    function render(now) {
      elapsed.current += Math.min(100, now - last);
      last = now;
      const fraction = reduced || (paused && !elapsed.current) ? 1 : Math.min(1, elapsed.current / duration);
      drawWater(ctx, pixels, flood, Math.ceil(fraction * flood.maxStep), elapsed.current);
    }
    function tick(now) {
      if (now - last >= 40) render(now);
      frame = requestAnimationFrame(tick);
    }
    render(last);
    if (!paused && !reduced) frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [flood, paused, reduced]);
  return <canvas ref={canvas} width={flood.cols} height={flood.rows} aria-hidden="true" />;
}

function position([x, y]) {
  return { left: x / CAMPUS.width * 100 + "%", top: y / CAMPUS.height * 100 + "%" };
}

function CampusMap({ flood, selected, onSelect, paused, reduced, replay }) {
  const wet = Boolean(flood?.area);
  return (
    <div className="campus-map" data-paused={paused || reduced}>
      <img src={campusImage} width={CAMPUS.width} height={CAMPUS.height} loading={selected ? "eager" : "lazy"}
        alt="ผังประกอบมหาวิทยาลัยศรีปทุม บางเขน มองจากด้านบน คลองอยู่ด้านซ้ายบนของภาพ" />
      {wet && <WaterLayer key={replay} flood={flood} paused={paused} reduced={reduced} />}
      <svg viewBox="0 0 1639 960" aria-hidden="true">
        {wet && (
          <g className="campus-surge" fill="none" strokeLinecap="round">
            <path d="M664 307 Q680 323 696 351" stroke="#1dcaf5" strokeWidth="39" opacity=".78" />
            <path d="M641 295 Q670 337 687 365 M663 289 Q672 323 705 366 M679 297 Q699 328 718 347 M657 310 L701 372"
              stroke="white" strokeWidth="5" strokeDasharray="3 9 6 10" />
          </g>
        )}
        {selected && (
          <g stroke="#102f46" strokeWidth="10">
            <line x1={selected.roof[0]} y1={selected.roof[1]} x2={selected.point[0]} y2={selected.point[1]} />
            <line x1={selected.roof[0]} y1={selected.roof[1]} x2={selected.point[0]} y2={selected.point[1]} stroke="white" strokeWidth="4" />
            <circle cx={selected.point[0]} cy={selected.point[1]} r="12" fill="#ffcc49" strokeWidth="5" />
          </g>
        )}
      </svg>
      <span className="campus-canal"><Waves size={17} aria-hidden="true" /> คลองบางบัว</span>
      {(selected || wet) && <span className="campus-inlet" style={position(CAMPUS.inlet)}>จุดน้ำเข้าสมมติ</span>}
      {selected && CAMPUS_POINTS.map((place) => (
        <button className="campus-marker" key={place.id} type="button" style={position(place.roof)}
          aria-label={`ดูจุดวัดใกล้อาคาร ${place.id}`} aria-pressed={selected === place} onClick={() => onSelect(place)}>
          <span>{place.id}</span>
        </button>
      ))}
    </div>
  );
}

export function stageLabel(cm) {
  if (cm === 0) return "น้ำเสมอตลิ่ง";
  return (cm > 0 ? "น้ำสูงกว่าตลิ่ง " : "น้ำต่ำกว่าตลิ่ง ") + Math.abs(cm) + " ซม.";
}

export function CampusScene({ flood, interactive = false, run = 0 }) {
  const [selected, setSelected] = useState(CAMPUS_POINTS.at(-1));
  const [pausedRun, setPausedRun] = useState(null);
  const paused = pausedRun === run && Boolean(flood?.area);
  const [replay, setReplay] = useState(0);
  const reduced = useSyncExternalStore(subscribe, reducedMotion);
  const depth = flood?.depthAt(selected.point);
  const play = () => {
    setPausedRun(null);
    setReplay((n) => n + 1);
  };

  return (
    <div className="campus-scene">
      <CampusMap flood={flood} paused={paused} reduced={reduced} replay={run + "-" + replay}
        selected={interactive ? selected : null} onSelect={setSelected} />
      <div className="campus-caption">
        {interactive && (
          <div className="campus-sample">
            <label htmlFor="sample">พื้นใกล้</label>
            <select id="sample" value={selected.id} onChange={(e) => setSelected(CAMPUS_POINTS.find((p) => p.id === Number(e.target.value)))}>
              {CAMPUS_POINTS.map(({ id }) => <option key={id} value={id}>อาคาร {id}</option>)}
            </select>
            <strong aria-live="polite">{depth > 0 ? `ลึก ${depth < 1 ? "< 1" : Math.round(depth)} ซม.` : "น้ำยังไม่ถึง"}</strong>
          </div>
        )}
        {Boolean(flood?.area) && !reduced && (
          <div className="campus-playback">
            <Button onClick={() => setPausedRun(paused ? null : run)}>{paused ? <Play size={16} /> : <Pause size={16} />}{paused ? "เล่นต่อ" : "หยุดภาพ"}</Button>
            {interactive && <Button onClick={play}><RotateCcw size={16} /> เล่นซ้ำ</Button>}
          </div>
        )}
      </div>
    </div>
  );
}

export function LiveCampus({ station }) {
  const levels = stationLevels(station);
  const stage = levels?.stageCm;
  const flood = useMemo(() => campusFlood(stage), [stage]);
  return (
    <section className="panel campus-live">
      <div className="panel-header">
        <h2>ผังมหาวิทยาลัยศรีปทุม · บางเขน</h2>
        {levels && <span className="campus-live-stage">{stageLabel(stage)}</span>}
      </div>
      {levels ? (
        <>
          <p className="body-text">ใช้ระดับน้ำคลอง {station.waterLevel.toFixed(2)} และ{station.bankLabel} {station.bank.toFixed(2)} ม.รทก. · {formatDate(station.measuredAt)} น.</p>
          <p className="panel-note">ภาพสมมติจากระดับน้ำที่สถานี จุดน้ำเข้าและขอบเขตน้ำในผังไม่ได้มาจากการตรวจวัดในมหาวิทยาลัย</p>
          <CampusScene flood={flood} />
        </>
      ) : (
        <p className="body-text">ยังแสดงผังไม่ได้ ต้องมีระดับน้ำและตลิ่งอ้างอิงเดียวกันจากข้อมูลสถานีที่เป็นปัจจุบัน</p>
      )}
    </section>
  );
}
