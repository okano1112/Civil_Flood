import { useEffect, useId, useRef, useState } from "react";
import { Waves, ZoomIn, ZoomOut } from "lucide-react";
import { formatDate } from "@/lib/format";
import campusImage from "@/assets/spu-bangkhen-aerial.jpg";
import { CAMPUS, CAMPUS_POINTS, stationLevels } from "./campusFlood";
import { FLOORS_MM, PARKING_TURN, POND_TURN } from "./campusSurvey";
import "./campus-scene.css";

function WaterLayer({ flood, progress }) {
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
  return <canvas ref={canvas} width={flood.cols} height={flood.rows} aria-hidden="true" />;
}

// Zoom around the entrance, keeping annotations at their normal text size.
const BUILDING_TWO = CAMPUS_POINTS.find((p) => p.id === 2);
const ZOOM = 2.65;
const ORIGIN_X = 84;
function position([x, y], scale) {
  return {
    left: (x / CAMPUS.width * 100 * scale - (scale - 1) * ORIGIN_X) + "%",
    top: (y / CAMPUS.height * 100 * scale - (scale - 1) * 100) + "%",
  };
}

function CampusMap({ flood, selected, onSelect, paused, progress }) {
  const wet = Boolean(flood?.cells);
  const surgeId = useId();
  const [close, setClose] = useState(false);
  const zoomed = close && selected?.id === 2;
  const scale = zoomed ? ZOOM : 1;
  const markers = zoomed ? [selected] : CAMPUS_POINTS;
  return (
    <div className="campus-map" data-paused={paused} data-zoom={zoomed}>
      <div className="campus-base" style={{ transform: `scale(${scale})`, transformOrigin: `${ORIGIN_X}% 100%` }}>
        <img src={campusImage} width={CAMPUS.width} height={CAMPUS.height} loading={selected ? "eager" : "lazy"}
          alt="ผังประกอบ ม.ศรีปทุม บางเขน ประตูหน้าอยู่ระหว่างอาคาร 2 กับสระน้ำ ติดถนนพหลโยธินด้านล่างของภาพ" />
        {wet && <WaterLayer flood={flood} progress={progress} />}
        <svg viewBox="0 0 1639 960" aria-hidden="true">
          {flood?.streetDepthMm > 0 && (
            <path d="M0 943 H1639" stroke="#029fdb" strokeWidth="34" opacity=".72" />
          )}
          {wet && (
            <g className="campus-surge" fill="none" strokeLinecap="round" strokeLinejoin="round">
              <defs>
                <linearGradient id={surgeId} x1="0" x2="0" y1="0" y2="1">
                  <stop stopColor="#04cef0" stopOpacity=".94" />
                  <stop offset=".26" stopColor="#0abde2" stopOpacity=".28" />
                  <stop offset=".51" stopColor="#0abde2" stopOpacity=".22" />
                  <stop offset=".56" stopColor="#07aedd" stopOpacity=".82" />
                  <stop offset="1" stopColor="#029fdb" stopOpacity=".16" />
                </linearGradient>
              </defs>
              <path d="M1116 947 Q1199 935 1181 840 L1205 832 Q1224 924 1290 947Z" fill={`url(#${surgeId})`} />
              <path d="M1152 945 Q1194 934 1192 894 M1168 952 Q1200 931 1204 891 M1247 939 Q1223 925 1216 892
                M1208 949 Q1219 932 1211 899 M1195 893 L1186 842 M1216 894 L1201 836"
                stroke="white" opacity=".88" strokeWidth="3" strokeDasharray="3 9 6 10" />
            </g>
          )}
          <path d="M1168 845 L1217 828" stroke="#102f46" strokeWidth="13" />
          <path d="M1168 845 L1217 828" stroke="#ffce54" strokeWidth="7" strokeDasharray="10 4" />
          {wet && <path d="M1201 857 L1183 817 M1177 836 L1183 817 L1202 823" stroke="#fff" strokeWidth="5"
            fill="none" strokeLinecap="round" strokeLinejoin="round" />}
          {zoomed && wet && (
            <g className="campus-route" stroke="white" strokeDasharray="5 7" fill="none" strokeWidth="2.5" strokeLinecap="round">
              {flood.depthAt([1206, 722]) > 0 && <path d="M1180 812 L1150 746 L1206 722" />}
              {flood.depthAt([1046, 706]) > 0 && <path d="M1150 746 L1134 714 L1098 706 H1046" />}
            </g>
          )}
          {selected && (
            <g stroke="#102f46" strokeWidth={9 / scale}>
              <line x1={selected.roof[0]} y1={selected.roof[1]} x2={selected.point[0]} y2={selected.point[1]} />
              <line x1={selected.roof[0]} y1={selected.roof[1]} x2={selected.point[0]} y2={selected.point[1]} stroke="white" strokeWidth={4 / scale} />
              <circle cx={selected.point[0]} cy={selected.point[1]} r={12 / scale} fill="#ffcc49" strokeWidth={5 / scale} />
            </g>
          )}
        </svg>
      </div>
      {selected ? (
        <button type="button" className="campus-zoom" aria-pressed={zoomed}
          onClick={() => { onSelect(BUILDING_TWO); setClose(!zoomed); }}>
          {zoomed ? <><ZoomOut size={17} /> ภาพรวม</> : <><ZoomIn size={17} /> ขยายประตู</>}
        </button>
      ) : <span className="campus-canal"><Waves size={17} aria-hidden="true" /> คลองบางบัว</span>}
      {zoomed && <>
        <span className="campus-spot parking" style={position(PARKING_TURN, scale)}>ลาน 8/1 · {level(PARKING_TURN[2])} ม.</span>
        <span className="campus-spot pond" style={position(POND_TURN, scale)}>เลียบสระ · {level(POND_TURN[2])} ม.</span>
      </>}
      <span className="campus-inlet">ประตูหน้า{zoomed && ` · ${level(flood.crestMm)} ม.`}</span>
      <span className="campus-road">ถนนพหลโยธิน</span>
      {!selected && <span className="campus-marker" style={position(BUILDING_TWO.roof, scale)}><span>2</span></span>}
      {selected && markers.map((place) => (
        <button className="campus-marker" key={place.id} type="button" style={position(place.roof, scale)}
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

const level = (mm) => (mm / 1000).toFixed(3);

function BuildingReading({ flood, selected, setSelected }) {
  const depth = flood.depthAt(selected.point);
  const ground = flood.groundAt(selected.point);
  const floors = FLOORS_MM[selected.id];
  const gap = floors ? floors[0] - (ground + depth) : null;
  return (
    <div className="campus-reading">
      <div className="campus-sample">
        <label htmlFor="sample">จุดวัดข้าง</label>
        <select id="sample" value={selected.id} onChange={(e) => setSelected(CAMPUS_POINTS.find((p) => p.id === Number(e.target.value)))}>
          {CAMPUS_POINTS.map(({ id }) => <option key={id} value={id}>อาคาร {id}</option>)}
        </select>
        <strong>{depth > 0 ? `น้ำลึก ${(depth / 10).toFixed(1)} ซม.` : "น้ำยังไม่ถึง"}</strong>
      </div>
      <p>{selected.id === 2 ? "ถนนด้านใน" : "พื้นโดยประมาณ"} {level(ground)} ม. · {floors ? `พื้นชั้น 1 ตามแบบ ${floors.map(level).join(" / ")} ม.` : "ยังไม่ยืนยันระดับพื้นชั้น 1"}</p>
      {depth > 0 && floors && <p className="campus-clearance" data-high={gap <= 0}>
        ผิวน้ำด้านนอก {level(ground + depth)} ม. {gap === 0 ? "เสมอ" : gap > 0 ? "ต่ำกว่า" : "สูงกว่า"}พื้นชั้น 1
        {floors.length > 1 && " จุดต่ำสุด"} {gap !== 0 && `${(Math.abs(gap) / 10).toFixed(1)} ซม.`}
      </p>}
    </div>
  );
}

export function CampusScene({ flood, paused, progress, children }) {
  const [selected, setSelected] = useState(BUILDING_TWO);
  return (
    <div className="campus-scene">
      <CampusMap flood={flood} paused={paused} progress={progress} selected={flood ? selected : null} onSelect={setSelected} />
      {children}
      {flood && <BuildingReading flood={flood} selected={selected} setSelected={setSelected} />}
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
