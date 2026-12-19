import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Box, Map, ZoomIn, ZoomOut } from "lucide-react";
import { formatDate } from "@/lib/format";
import { drawGround, drawStructures, ROAD_MEDIAN_Y } from "./campusLandscape";
import { PERIMETER } from "./campusPlan";
import { BUILDINGS, C, FRAME, S, camera } from "./campusView";
import { CAMPUS, CAMPUS_POINTS, stationLevels } from "./campusFlood";
import { EXIT_GATE, GATES, FLOORS_MM, FRONT_GATE, GATE_RISE_MM, PARKING_TURN, POND_TURN } from "./campusSurvey";
import "./campus-scene.css";

function WaterLayer({ flood, progress, view }) {
  const canvas = useRef(null);
  useEffect(() => {
    const ctx = canvas.current.getContext("2d");
    if (!ctx) return;
    const { cols, rows, order, cells, depth, steps, step, maxStep } = flood;
    const pixels = ctx.createImageData(cols, rows);
    const data = pixels.data;
    const phase = progress * 24;
    for (let k = 0; k < cells; k++) {
      const i = order[k];
      const x = i % cols;
      const y = Math.floor(i / cols);
      const shade = Math.min(1, depth[i] / 500);
      const crest = Math.sin(steps[k] * 0.17 - phase + Math.sin(x / 4) + Math.cos(y / 5));
      const chop = Math.sin(y * 2.4 + Math.sin(x * 0.72 + y) - phase) * Math.cos(x * 0.37 + phase);
      const edge = !depth[i - 1] || !depth[i + 1] || !depth[i - cols] || !depth[i + cols];
      const front = step < maxStep && step - steps[k] < 5 + chop;
      const foam = front ? 145 : edge ? 52 : 0;
      const glint = Math.max(0, crest + chop - 1.25) * 165 + 10 * chop;
      data[4 * i] = 3 + glint + foam;
      data[4 * i + 1] = 195 - 113 * shade + glint + foam;
      data[4 * i + 2] = 244 - 51 * shade + glint;
      data[4 * i + 3] = 162 + 50 * shade + foam;
    }
    ctx.putImageData(pixels, 0, 0);
  }, [flood, progress]);
  // A CSS affine transform keeps the small animated depth grid above the
  // pavement but under the fixed buildings, without redrawing either layer.
  const [x,y] = view.point([0,0]);
  const [rightX,rightY] = view.point([flood.cols * CAMPUS.cell,0]);
  const [bottomX,bottomY] = view.point([0,flood.rows * CAMPUS.cell]);
  const {width,height} = FRAME;
  const matrix = [(rightX-x)/width,(rightY-y)/width,(bottomX-x)/height,(bottomY-y)/height,0,0];
  const transform = `translate(${100*x/width}%,${100*y/height}%) matrix(${matrix.join(",")})`;
  return <canvas className="campus-water" ref={canvas} width={flood.cols} height={flood.rows}
    style={{ transform }} aria-hidden="true" />;
}

function SiteLayer({ view, draw }) {
  const canvas = useRef(null);
  useLayoutEffect(() => {
    const node = canvas.current;
    function paint() {
      const ctx = node.getContext("2d");
      if (!ctx) return;
      ctx.clearRect(0,0,node.width,node.height);
      ctx.save();
      ctx.scale(node.width/FRAME.width,node.height/FRAME.height);
      view.transform(ctx);
      draw(ctx,view.lift,view.focus);
      ctx.restore();
    }
    paint();
    if (document.fonts?.status === "loading") document.fonts.addEventListener("loadingdone",paint);
    return () => document.fonts?.removeEventListener("loadingdone",paint);
  }, [view,draw]);
  return <canvas ref={canvas} width={FRAME.width} height={FRAME.height} aria-hidden="true" />;
}

const BUILDING_TWO = CAMPUS_POINTS.find((p) => p.id === 2);
const position = ([x,y]) => ({left: x/FRAME.width*100+"%",top: y/FRAME.height*100+"%"});
const visible = ([x,y]) => x>45 && x<FRAME.width-45 && y>45 && y<FRAME.height-45;

// Undo the rotation used to draw the street. The pool stays outside the
// surveyed perimeter and stops at the median. Only the gate flows cross it.
const curb = Math.ceil(Math.max(...PERIMETER.map(([x,y]) => y*C-x*S)));
const frontage = PERIMETER.map(([x,y]) => x*C+y*S);
const approach = Math.min(...frontage) - 200;
const departure = Math.max(...frontage) + 300;
// A rounded leading edge and a shallow, uneven fringe in a 68-unit strip.
const poolEdge = "M-26 0 C12 5 6 24 -34 30 S-83 58 -160 60" +
  " c-50 3 -55 -10 -118 0 s-71 -9 -112 0 q-32 10 -70 0".repeat(10);

function RoadPool({ view, depthMm, progress = 1 }) {
  const id = useId();
  const [x,y] = view.point([0,0]);
  const front = approach + (departure - approach) * progress;
  // Illustrative lane coverage, not an estimate of the street crossfall.
  const spread = Math.min(1, Math.sqrt(depthMm / GATE_RISE_MM));
  const width = 12 + (ROAD_MEDIAN_Y - curb - 12) * spread;
  const shade = Math.min(1, depthMm / 500);
  return (
    <g className="campus-road-pool" transform={`translate(${x} ${y}) scale(${view.zoom} ${view.zoom * view.tilt}) translate(${front} ${curb}) scale(1 ${width / 68})`}>
      <defs>
        <linearGradient id={id} x2="0" y2="1">
          <stop stopColor="#75f0ff" />
          <stop offset=".19" stopColor={`hsl(${188 + shade*19} 93% ${51 - shade*9}%)`} />
          <stop offset=".7" stopColor={`hsl(${194 + shade*23} 95% ${44 - shade*11}%)`} />
          <stop offset="1" stopColor="#55e7fa" />
        </linearGradient>
        <clipPath id={`${id}-bank`}><path d={poolEdge + " V0Z"} /></clipPath>
      </defs>
      <g clipPath={`url(#${id}-bank)`}>
        <rect x="-3200" width="3200" height="68" fill={`url(#${id})`} opacity={.62 + .24*shade} />
        <g className="campus-current" stroke="#e2ffff" strokeLinecap="round" opacity={.62 - .2*shade}>
          <path d="M-3200 12H0" strokeWidth="3.5" strokeDasharray="34 13 5 41 20 67" />
          <path d="M-3200 30H0" strokeWidth="2.5" strokeDasharray="12 69 25 12 6 56" />
          <path d="M-3200 47H0" strokeWidth="3" strokeDasharray="5 21 21 54 35 44" />
        </g>
        <path d={poolEdge} fill="none" stroke="#d9ffff" strokeWidth="6" />
      </g>
    </g>
  );
}

function GateFlow({ view, flood, gates }) {
  if (!flood?.streetDepthMm) return null;
  const path = (points) => "M" + points.map(p => view.point(p).join(",")).join(" L");
  const flowing = gates.filter(gate => gate.active);
  const rear = gates.find(gate => gate.code === "D");
  const rearLane = path([[920,74], [1350,77], [1800,81]]);
  return (
    <svg viewBox="0 0 2000 1140" aria-hidden="true">
      <RoadPool view={view} depthMm={flood.streetDepthMm} progress={flood.roadProgress} />
      {rear.enabled && (
        <g strokeLinecap="round" fill="none">
          <path d={rearLane} stroke="#139fc9" opacity=".78" pathLength="1" strokeDasharray={`${flood.roadProgress} 1`}
            strokeWidth={view.zoom * (8 + 15 * Math.min(1, flood.streetDepthMm / 175))} />
          {flood.roadProgress === 1 && <g className="campus-current">
            <path d={rearLane} stroke="#aff4ff" strokeWidth={view.zoom * 2.5} strokeDasharray="20 14 5 17" />
          </g>}
        </g>
      )}
      {flowing.map(({ code, point, site }) => (
        <g className="campus-surge" data-gate={code} key={code} fill="none" strokeLinecap="round">
          {/* The Soi Bang Bua approach runs in the opposite direction. */}
          <g transform={`translate(${point.join(" ")}) scale(${view.zoom * (code === "A" ? 1 : .72)} ${view.zoom * view.tilt}) ${code === "D" ? "rotate(152.2) scale(.64 .4)" : ""}`}>
            <path d="M-72 73 Q-20 66 -18 0 H18 Q20 66 72 73Z" fill="#12c4ee" opacity=".67" />
            <path className="campus-route" d="M-31 70 Q-9 53 -11 0 M9 75 L0 0 M36 70 Q14 48 11 0"
              stroke="white" strokeWidth="4" strokeDasharray="6 8" />
          </g>
          {flood.depthAt(site.inside) > 0 && <path className="campus-route" stroke="white" strokeWidth={3*view.zoom}
            strokeDasharray="6 8" d={path([site.inlet, site.inside])} />}
        </g>
      ))}
      {/* When the two fronts meet, the depth grid cannot determine which way
          the water travels along the pond. Only indicate the two inflows. */}
      {flowing.length === 1 && flowing[0].site === FRONT_GATE && (
        <g fill="none" stroke="#fff" strokeWidth={2.6*view.zoom} strokeLinecap="round" strokeDasharray="6 8">
          {flood.depthAt([1402,893]) > 0 && <path className="campus-route" d={path([FRONT_GATE.inside,POND_TURN,[1402,893]])} />}
          {flood.depthAt([1190,763]) > 0 && <path className="campus-route" d={path([FRONT_GATE.inside,[1289,832],PARKING_TURN,[1190,763]])} />}
        </g>
      )}
    </svg>
  );
}

function CampusMap({ flood, selected, onSelect, paused, progress, focus, setFocus }) {
  const [plan,setPlan] = useState(false);
  const view = useMemo(() => camera(plan,focus), [plan,focus]);
  const zoomed = focus === "gate";
  const extra = focus === "C" || focus === "D";
  const gates = (flood?.gates ?? GATES).map(gate => ({
    ...gate, point: view.point(gate.site.inlet),
  }));
  const showGate = code => !focus || (zoomed && (code === "A" || code === "B")) || focus === code;
  const sample = view.point(selected.point);
  const zoomEntry = (code, id) => {
    onSelect(CAMPUS_POINTS.find(place => place.id === id));
    setPlan(true);
    setFocus(code);
  };
  const marker = (p) => {
    // The media centre is tucked behind 9. Keep its number above the west end.
    const hidden = p.id===12 && !plan && focus?.id!==12;
    return view.point(hidden ? [1410,164] : p.roof, hidden ? 184 : BUILDINGS[p.id][1]);
  };
  const [sx,sy] = sample;
  const [mx,my] = marker(selected);
  const select = (place) => {
    onSelect(place);
    setFocus(place);
  };

  return (
    <div className="campus-viewport" data-focused={Boolean(focus)} data-simulation={Boolean(flood)}
      role="group" aria-label="ผัง ม.ศรีปทุม บางเขน จุด A ใกล้อาคาร 2 จุด B ทางออกอีกฝั่งของสระ จุด C หน้าอาคาร 11 และ D หลังอาคาร 10">
      <div className="campus-tools">
        <button type="button" onClick={() => {
          if (!focus) onSelect(BUILDING_TWO);
          setFocus(focus ? null : "gate");
        }}>
          {focus ? <><ZoomOut size={16} /> ภาพรวม</> : <><ZoomIn size={16} /> ขยายประตู</>}
        </button>
        {!focus && <>
          <button type="button" onClick={() => zoomEntry("C", 11)}>C · หน้า 11</button>
          <button type="button" onClick={() => zoomEntry("D", 10)}>D · หลัง 10</button>
        </>}
        {(zoomed || focus === "pond") && (
          <button type="button" onClick={() => setFocus(zoomed ? "pond" : "gate")}>
            {zoomed ? "ขยายสระ" : "ประตู A และ B"}
          </button>
        )}
        <button type="button" onClick={() => setPlan(!plan)} aria-pressed={plan}>
          {plan ? <><Box size={16} /> มุมอาคาร</> : <><Map size={16} /> มุมผัง</>}
        </button>
      </div>
      <div className="campus-map" data-paused={paused} data-zoom={zoomed}>
        <SiteLayer view={view} draw={drawGround} />
        {Boolean(flood?.cells) && <WaterLayer flood={flood} progress={progress} view={view} />}
        <GateFlow view={view} flood={flood} gates={gates} />
        <SiteLayer view={view} draw={drawStructures} />
        <svg viewBox="0 0 2000 1140" aria-hidden="true" fill="none" strokeLinecap="round">
          {flood && gates.map(({ code, point, active, enabled }) => showGate(code) && visible(point) && (
            <g key={code} transform={`translate(${point.join(" ")}) scale(${view.zoom}) ${code === "D" ? "rotate(152.2)" : ""}`}>
              <path d="M-27 0H27" stroke="#17334e" strokeWidth="10" />
              <path d="M-27 0H27" stroke={enabled ? "#ffce54" : "#88949d"} strokeWidth="6" strokeDasharray="7 6" />
              {active && <g strokeLinejoin="round">
                <path d="M4 21L0 0L-12 -23M-16 -6L-12 -23L5 -16" stroke="#075579" strokeWidth="11" />
                <path d="M4 21L0 0L-12 -23M-16 -6L-12 -23L5 -16" stroke="#fff" strokeWidth="6" />
              </g>}
            </g>
          ))}
          {flood && !extra && visible(sample) && (
            <g stroke="#102f46">
              <path d={`M${mx} ${my} L${sx} ${sy}`} strokeWidth="7" />
              <path d={`M${mx} ${my} L${sx} ${sy}`} stroke="white" strokeWidth="3" />
              <circle cx={sx} cy={sy} r="12" fill="#ffce54" strokeWidth="5" />
            </g>
          )}
        </svg>
        {!focus && <div className="campus-signature">
          <img src="/spu-logo.png" width="1113" height="666" alt="SPU" />
          <span>วิทยาเขตบางเขน</span>
        </div>}
        {extra && plan && (
          <span className="campus-roof-label" style={position(view.point(focus === "D" ? [1245,210] : [463,383]))}>
            อาคาร {selected.id}
          </span>
        )}
        {focus === "pond" && <span className="campus-pond-title">สระน้ำพุ · ป้ายมหาวิทยาลัย</span>}
        {zoomed && flood && <>
          <span className="campus-spot parking" style={position(view.point(PARKING_TURN))}>ลาน 8/1 <span>{level(PARKING_TURN[2])} ม.</span></span>
          <span className="campus-spot pond" style={position(view.point(POND_TURN))}>เลียบสระ <span>{level(POND_TURN[2])} ม.</span></span>
          <span className="campus-spot exit" style={position(view.point(EXIT_GATE.inside))}>ถนนด้านใน B <span>{level(EXIT_GATE.insideMm)} ม.</span></span>
        </>}
        {gates.map(({ code, name, point, active, crestMm, enabled }) => showGate(code) && visible(point) && (
          <span key={code} className="campus-inlet" style={position(point)} data-gate={code} data-active={active} data-enabled={enabled}>
            <b>{code}<span> {name}</span></b>
            {focus && flood && <span>{enabled ? level(crestMm) + " ม." : "ปิด"}</span>}
          </span>
        ))}
        {!focus && <span className="campus-bts">BTS บางบัว</span>}
        {CAMPUS_POINTS.map(place => (!focus || (!extra && focus !== "pond" && place === selected)) && visible(marker(place)) && (
          <button className="campus-marker" key={place.id} type="button" style={position(marker(place))}
            aria-label={flood ? `ดูจุดวัดใกล้อาคาร ${place.id}` : `ขยายอาคาร ${place.id}`} title={BUILDINGS[place.id][0]}
            aria-pressed={selected === place} onClick={() => select(place)}>
            <span>{place.id}</span>
          </button>
        ))}
      </div>
      {extra && (
        <span className="campus-road">
          {focus === "C" ? "หน้าอาคาร 11 · พหลโยธิน" : "หลังอาคาร 10 · ซอยบางบัว"}
          {flood && <b>{gates.find(g => g.code === focus).active ? "น้ำผ่าน" : "น้ำไม่ผ่าน"}</b>}
        </span>
      )}
      {(!focus || zoomed) && (
        <span className="campus-road">
          ถนนพหลโยธิน
          {flood && <b>{flood.streetDepthMm > 0 ? `น้ำลึก ${(flood.streetDepthMm / 10).toFixed(1)} ซม.` : "ถนนแห้ง"}</b>}
        </span>
      )}
    </div>
  );
}

export function stageLabel(cm) {
  if (cm === 0) return "น้ำเสมอตลิ่ง";
  return (cm > 0 ? "น้ำสูงกว่าตลิ่ง " : "น้ำต่ำกว่าตลิ่ง ") + Math.abs(cm) + " ซม.";
}

const level = (mm) => (mm / 1000).toFixed(3);

function BuildingReading({ flood, selected }) {
  const depth = flood.depthAt(selected.point);
  const ground = flood.groundAt(selected.point);
  const floors = FLOORS_MM[selected.id];
  const gap = floors ? floors[0] - (ground + depth) : null;
  return (
    <div className="campus-reading">
      <p><strong>{depth > 0 ? `น้ำลึก ${(depth / 10).toFixed(1)} ซม.` : "น้ำยังไม่ถึง"}</strong> · {selected.id === 2 ? "ถนนด้านใน" : "พื้นตรงจุดวัด"} {level(ground)} ม. · {floors ? `พื้นชั้น 1 ตามแบบ ${floors.map(level).join(" / ")} ม.` : "ยังไม่ยืนยันระดับพื้นชั้น 1"}</p>
      {depth > 0 && floors && <p className="campus-clearance" data-high={gap <= 0}>
        ผิวน้ำด้านนอก {level(ground + depth)} ม. {gap === 0 ? "เสมอ" : gap > 0 ? "ต่ำกว่า" : "สูงกว่า"}พื้นชั้น 1
        {floors.length > 1 && " จุดต่ำสุด"} {gap !== 0 && `${(Math.abs(gap) / 10).toFixed(1)} ซม.`}
      </p>}
    </div>
  );
}

export function CampusScene({ flood, paused, progress, children, suggestedFocus = null }) {
  const [selected, setSelected] = useState(BUILDING_TWO);
  // Once a viewer changes the camera (including selecting the overview),
  // keep their choice until the next explicit demonstration.
  const [manualFocus, setFocus] = useState();
  const focus = manualFocus === undefined ? suggestedFocus : manualFocus;
  return (
    <div className="campus-scene">
      <CampusMap flood={flood} paused={paused} progress={progress} selected={selected} onSelect={setSelected}
        focus={focus} setFocus={setFocus} />
      {children}
      <div className="campus-sample">
        <label htmlFor="sample">{flood ? "จุดวัดข้าง" : "ดูอาคาร"}</label>
        <select id="sample" value={selected.id} onChange={(e) => {
          const next=CAMPUS_POINTS.find((p) => p.id === Number(e.target.value));
          setSelected(next);
          setFocus(next);
        }}>
          {CAMPUS_POINTS.map(({ id }) => <option key={id} value={id}>อาคาร {id}</option>)}
        </select>
        <span>{BUILDINGS[selected.id][0]}{[8,12].includes(selected.id) && " · เลขตามผังเดิม"}</span>
        {(!focus || typeof focus === "string") && <button type="button" className="button" onClick={() => setFocus(selected)}>
          <ZoomIn size={16} /> ขยายอาคาร
        </button>}
      </div>
      {flood && <BuildingReading flood={flood} selected={selected} />}
    </div>
  );
}

export function LiveCampus({ station }) {
  const levels = stationLevels(station);
  return (
    <section className="panel campus-live">
      <div className="panel-header">
        <h2>ผังมหาวิทยาลัยศรีปทุม · บางเขน</h2>
        {levels && <span className="campus-live-stage">{stageLabel(levels.stageCm)}</span>}
      </div>
      {levels ? (
        <>
          <p className="body-text">ระดับน้ำคลอง {station.waterLevel.toFixed(2)} และ{station.bankLabel} {station.bank.toFixed(2)} ม.รทก. · {formatDate(station.measuredAt)} น.</p>
          <p className="panel-note">A ข้างอาคาร 2 · B ทางออกข้างสระ · C หน้าอาคาร 11 · D หลังอาคาร 10 ยังไม่มีค่าตรวจวัดน้ำที่ทางเข้า จึงใช้ค่าจากคลองยืนยันน้ำท่วมในมหาวิทยาลัยไม่ได้</p>
          <CampusScene />
        </>
      ) : (
        <p className="body-text">ยังแสดงผังไม่ได้ ต้องมีระดับน้ำและตลิ่งอ้างอิงเดียวกันจากข้อมูลสถานีที่เป็นปัจจุบัน</p>
      )}
    </section>
  );
}
