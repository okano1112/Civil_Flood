import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Box, Map, ZoomIn, ZoomOut } from "lucide-react";
import { formatDate } from "@/lib/format";
import { drawGround, drawStructures } from "./campusLandscape";
import { BUILDINGS, FRAME, camera } from "./campusView";
import { CAMPUS, CAMPUS_POINTS, stationLevels } from "./campusFlood";
import { FLOORS_MM, FRONT_GATE, PARKING_TURN, POND_TURN } from "./campusSurvey";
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

function GateFlow({ view, flood }) {
  if (!flood?.streetDepthMm) return null;
  const xy = (p) => view.point(p).join(",");
  const path = (points) => "M"+points.map(xy).join(" L");
  const gate = FRONT_GATE.inlet;
  const water = `M${xy([1210,1030])} Q${xy([1271,1058])} ${xy([1303,989])} L${xy([1334,1005])} Q${xy([1318,1076])} ${xy([1380,1119])}Z`;
  return (
    <svg viewBox="0 0 2000 1140" aria-hidden="true">
      <path d={path([[-200,275],[2300,1594]])} stroke="#029ed8" opacity=".66" strokeWidth={45*view.zoom} />
      {flood.cells>0 && (
        <g className="campus-surge" fill="none" strokeLinecap="round" strokeLinejoin="round">
          <path d={water} fill="#12c4ee" opacity=".53" />
          <path className="campus-route" d={`M${xy([1252,1053])} Q${xy([1281,1058])} ${xy([1304,1002])}
            M${xy(FRONT_GATE.street)} L${xy(gate)} M${xy([1321,1090])} Q${xy([1320,1057])} ${xy([1329,1012])}`}
            stroke="white" strokeWidth={3.5*view.zoom} strokeDasharray="5 12" />
          {flood.depthAt([1402,893])>0 && <path className="campus-route" stroke="#fff" strokeWidth={2.6*view.zoom}
            strokeDasharray="6 11" d={path([[1306,967],FRONT_GATE.inside,POND_TURN,[1402,893]])} />}
          {flood.depthAt([1190,763])>0 && <path className="campus-route" stroke="#fff" strokeWidth={2.6*view.zoom}
            strokeDasharray="6 11" d={path([FRONT_GATE.inside,[1289,832],PARKING_TURN,[1190,763]])} />}
        </g>
      )}
    </svg>
  );
}

function CampusMap({ flood, selected, onSelect, paused, progress, focus, setFocus }) {
  const [plan,setPlan] = useState(false);
  const view = useMemo(() => camera(plan,focus), [plan,focus]);
  const zoomed = focus === "gate";
  const gate = view.point(FRONT_GATE.inlet);
  const sample = view.point(selected.point);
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
    <div className="campus-viewport" data-focused={Boolean(focus)}
      role="group" aria-label="ผัง ม.ศรีปทุม บางเขน ประตูหลักอยู่ระหว่างอาคาร 2 กับสระน้ำ ติดถนนพหลโยธิน">
      <div className="campus-tools">
        <button type="button" onClick={() => {
          if (!focus) onSelect(BUILDING_TWO);
          setFocus(focus ? null : "gate");
        }}>
          {focus ? <><ZoomOut size={16} /> ภาพรวม</> : <><ZoomIn size={16} /> ขยายประตู</>}
        </button>
        {(zoomed || focus === "pond") && (
          <button type="button" onClick={() => setFocus(zoomed ? "pond" : "gate")}>
            {zoomed ? "ขยายสระ" : "ประตูหลัก"}
          </button>
        )}
        <button type="button" onClick={() => setPlan(!plan)} aria-pressed={plan}>
          {plan ? <><Box size={16} /> มุมอาคาร</> : <><Map size={16} /> มุมผัง</>}
        </button>
      </div>
      <div className="campus-map" data-paused={paused} data-zoom={zoomed}>
        <SiteLayer view={view} draw={drawGround} />
        {Boolean(flood?.cells) && <WaterLayer flood={flood} progress={progress} view={view} />}
        <GateFlow view={view} flood={flood} />
        <SiteLayer view={view} draw={drawStructures} />
        <svg viewBox="0 0 2000 1140" aria-hidden="true" fill="none" strokeLinecap="round">
          {flood && visible(gate) && (
            <g transform={`translate(${gate.join(" ")}) scale(${view.zoom})`}>
              <path d="M-27 0H27" stroke="#17334e" strokeWidth="10" />
              <path d="M-27 0H27" stroke="#ffce54" strokeWidth="6" strokeDasharray="7 6" />
              {flood.cells>0 && <path d="M3 19L-3 -22M-15 -6L-3 -22L12 -9" stroke="#fff" strokeWidth="5" />}
            </g>
          )}
          {flood && visible(sample) && (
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
        {focus === "pond" && <span className="campus-pond-title">สระน้ำพุ · ป้ายมหาวิทยาลัย</span>}
        {zoomed && flood && <>
          <span className="campus-spot parking" style={position(view.point(PARKING_TURN))}>ลาน 8/1 <span>{level(PARKING_TURN[2])} ม.</span></span>
          <span className="campus-spot pond" style={position(view.point(POND_TURN))}>เลียบสระ <span>{level(POND_TURN[2])} ม.</span></span>
        </>}
        {(!focus || zoomed) && <>
          <span className="campus-inlet" style={position(gate)}>ประตูหลัก {zoomed && flood && <span>{level(flood.crestMm)} ม.</span>}</span>
          <span className="campus-road">ถนนพหลโยธิน</span>
        </>}
        {!focus && <span className="campus-bts">BTS บางบัว</span>}
        {CAMPUS_POINTS.map(place => (!focus || (focus !== "pond" && place === selected)) && visible(marker(place)) && (
          <button className="campus-marker" key={place.id} type="button" style={position(marker(place))}
            aria-label={flood ? `ดูจุดวัดใกล้อาคาร ${place.id}` : `ขยายอาคาร ${place.id}`} title={BUILDINGS[place.id][0]}
            aria-pressed={selected === place} onClick={() => select(place)}>
            <span>{place.id}</span>
          </button>
        ))}
      </div>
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

export function CampusScene({ flood, paused, progress, children }) {
  const [selected, setSelected] = useState(BUILDING_TWO);
  const [focus,setFocus] = useState(null);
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
          <p className="panel-note">ประตูหน้าอยู่ติดอาคาร 2 ขณะนี้ยังไม่มีค่าระดับน้ำที่ประตู จึงใช้ค่าจากคลองยืนยันสภาพน้ำท่วมในมหาวิทยาลัยไม่ได้</p>
          <CampusScene />
        </>
      ) : (
        <p className="body-text">ยังแสดงผังไม่ได้ ต้องมีระดับน้ำและตลิ่งอ้างอิงเดียวกันจากข้อมูลสถานีที่เป็นปัจจุบัน</p>
      )}
    </section>
  );
}
