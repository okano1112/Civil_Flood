import { useId, useState } from "react";
import { CloudRain, MoveVertical, Pause, Play } from "lucide-react";
import { elevationUnit, formatDate, formatNumber, isNumber } from "@/lib/format";
import { buildWaterProfile, layoutWaterProfileLabels } from "@/lib/waterProfile";
import { getProfileRain } from "@/lib/waterProfileRain";
import { EmptyState } from "./Monitoring";
import { Button } from "./ui/button";
import { RainSurfaceRipples, WaterSceneRain } from "./WaterSceneRain";

const PLOT = { left: 67, right: 599, top: 39, bottom: 307 };
const CHANNEL = { leftBank: 150, rightBank: 489, leftBed: 221, rightBed: 416 };
const GAP_X = 311;
const LABEL = { anchor: 343, left: 373, right: 590, height: 30, top: 35, bottom: 290, gap: 34 };
const WATER_LEVEL_STROKE = "#83e4fc";
const REFERENCES = {
  bank: { label: "ตลิ่ง", stroke: "#a4c5c4", mark: "#526879" },
  warning: { label: "เฝ้าระวัง", stroke: "#f9c078", mark: "#985216" },
  critical: { label: "วิกฤต", stroke: "#fd9ab1", mark: "#a8294e" },
  bed: { label: "ท้องคลอง", stroke: "#8fbbbf", mark: "#526879" },
};
const AXIS_FORMAT = new Intl.NumberFormat("en", { maximumFractionDigits: 2, useGrouping: false });
const SURFACE_WAVE = " q18 -7 36 0 t36 0".repeat(10);
const REFLECTION_WAVE = " q18 -4 36 0 t36 0".repeat(10);
const WATER_GLINTS = "M91 29h28m34 17h36m46-13h25m33 29h36m35-28h27m28 22h19m43-22h31m26 17h22";

function referenceStyle({ kinds }) {
  if (kinds.includes("critical")) return REFERENCES.critical;
  if (kinds.includes("warning")) return REFERENCES.warning;
  return REFERENCES[kinds[0]];
}

function referenceLabel(kind, bankLabel) {
  return kind === "bank" ? bankLabel : REFERENCES[kind].label;
}

function plotY(value, { min, max }) {
  const proportion = (value / 2 - min / 2) / (max / 2 - min / 2);
  return PLOT.bottom - (PLOT.bottom - PLOT.top) * proportion;
}

function CanalPlants({ bankY }) {
  return (
    <g aria-hidden="true" className="water-bank-plants">
      {[
        { x: 94, scale: 0.8 }, { x: 121, scale: 1.05 },
        { x: 514, scale: -0.9 }, { x: 577, scale: -0.78 },
      ].map(({ x, scale }) => (
        <g key={x} transform={`translate(${x} ${bankY}) scale(${scale} ${Math.abs(scale)})`}>
          <path d="M0 0Q-6-12-12-17Q-4-16 1-6Q0-22 7-32Q5-12 6-4Q10-16 19-21Q13-9 9 0Z" />
          <path d="M14 0Q22-12 26-11L19 0M-7 0Q-14-7-21-8L-10 0" />
        </g>
      ))}
    </g>
  );
}

function CanalSky({ skyId, boundsId }) {
  return (
    <g clipPath={`url(#${boundsId})`} aria-hidden="true">
      <rect x={PLOT.left} y="10" width={PLOT.right - PLOT.left} height={PLOT.bottom - 10} fill={`url(#${skyId})`} />
      <path className="water-sky-light" d="M238 10h95l-89 158H75zM379 10h47l-74 125H244z" />
      <path className="water-sky-cloud" d="M79 61c20-6 22-18 42-17c14 1 17 10 31 10c9 0 15 4 20 7ZM351 49c17-6 24-13 38-13c15 0 20 9 36 9c13 0 22 1 35 4ZM418 81c24-7 27-17 46-18c23-2 28 13 44 13c14 0 25 1 41 5Z" />
      <path className="water-sky-horizon" d="M65 126c50-30 98-29 151-13c39-24 94-22 146-10c83-25 138-20 240 14v201H65Z" />
    </g>
  );
}

function LevelLabels({ markers }) {
  return (
    <g aria-hidden="true" className="water-level-labels">
      {markers.map(({ kind, y, labelY, stroke, name, value }) => (
        <g key={kind}>
          <path d={`M${LABEL.anchor} ${y} L${LABEL.left - 7} ${labelY} H${LABEL.left}`} fill="none" stroke={stroke} strokeWidth="2" />
          <circle cx={LABEL.anchor} cy={y} r="2.8" fill={stroke} />
          <rect x={LABEL.left} y={labelY - LABEL.height / 2} width={LABEL.right - LABEL.left} height={LABEL.height} rx="6" fill="#102c3c" fillOpacity=".96" stroke={stroke} strokeOpacity=".62" />
          <text className="water-level-label-name" x={LABEL.left + 10} y={labelY} dy=".32em">{name}</text>
          <text className="water-level-label-value" x={LABEL.right - 10} y={labelY} dy=".32em" textAnchor="end" fill={stroke}>{formatNumber(value)}</text>
        </g>
      ))}
    </g>
  );
}

function WaterSection({ profile, bank, bankLabel, bed, unit, weather, motion, waterMotion, hasWaterFill }) {
  const id = useId();
  const clipId = id + "-water";
  const boundsId = id + "-scene";
  const titleId = id + "-title";
  const descriptionId = id + "-description";
  const skyId = id + "-sky";
  const soilId = id + "-soil";
  const hatchId = id + "-hatch";
  const waterFillId = id + "-fill";
  const wet = weather === "wet";
  const { scale, references, waterLevel, bankComparison } = profile;
  const waterY = plotY(waterLevel, scale);
  const markers = layoutWaterProfileLabels([
    { kind: "water", y: waterY, stroke: WATER_LEVEL_STROKE, name: "ระดับน้ำ", value: waterLevel },
    ...references.flatMap((reference) => reference.kinds.map((kind) => ({
      kind, y: plotY(reference.value, scale), name: referenceLabel(kind, bankLabel), value: reference.value,
      stroke: reference.value === waterLevel ? WATER_LEVEL_STROKE : referenceStyle(reference).stroke,
    }))),
  ], LABEL);
  const bankY = isNumber(bank) ? plotY(bank, scale) : null;
  const bedY = isNumber(bed) ? plotY(bed, scale) : null;
  const hasChannel = bankY !== null && bedY !== null && bankY < bedY;
  const hasGap = bankComparison && bankComparison.kind !== "level";
  const { left, right, top, bottom } = PLOT;
  const { leftBank, rightBank, leftBed, rightBed } = CHANNEL;
  const ground = `M${left} ${bankY} H${leftBank} L${leftBed} ${bedY} H${rightBed} L${rightBank} ${bankY} H${right}`;
  const soilArea = `${ground} V${bottom} H${left} Z`;
  const channelArea = hasChannel
    ? `M${leftBank} ${top} H${rightBank} V${bankY} L${rightBed} ${bedY} H${leftBed} L${leftBank} ${bankY} Z`
    : `M${left} ${top} H${right} V${bedY} H${left} Z`;

  return (
    <svg
      className="water-profile"
      viewBox="0 0 620 326"
      role="img"
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      data-weather={weather}
      data-motion={motion}
      data-water-motion={waterMotion}
      style={{
        "--water-y": `${waterY}px`,
        "--bank-y": `${bankY ?? waterY}px`,
        "--bank-gap": waterY - (bankY ?? waterY),
      }}
    >
      <title id={titleId}>หน้าตัดคลองบางบัว</title>
      <desc id={descriptionId}>{markers.map(({ name, value }) => `${name} ${formatNumber(value)} ${unit}`.trim()).join(" · ")}</desc>
      <defs>
        <clipPath id={boundsId}><rect x={left} y="10" width={right - left} height={bottom - 10} rx="11" /></clipPath>
        {bedY !== null && <clipPath id={clipId}><path d={channelArea} /></clipPath>}
        <linearGradient id={skyId} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop className="water-sky-top" offset="0%" />
          <stop className="water-sky-lower" offset="46%" />
          <stop offset="100%" stopColor="#122d42" />
        </linearGradient>
        <linearGradient id={soilId} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop stopColor="#3e6665" />
          <stop offset="100%" stopColor="#173a43" />
        </linearGradient>
        <linearGradient id={waterFillId} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop stopColor="#329fbe" />
          <stop offset="38%" stopColor="#1c779b" />
          <stop offset="100%" stopColor="#164c72" />
        </linearGradient>
        <pattern id={hatchId} patternUnits="userSpaceOnUse" width="18" height="18" patternTransform="rotate(27)">
          <path d="M0 0V18" stroke="#9cbfae" strokeOpacity=".13" />
        </pattern>
      </defs>

      <CanalSky skyId={skyId} boundsId={boundsId} />
      {hasChannel && (
        <g clipPath={`url(#${boundsId})`}>
          <path d={soilArea} fill={`url(#${soilId})`} />
          <path d={soilArea} fill={`url(#${hatchId})`} />
          <path d={ground} fill="none" stroke="#8ab9a5" strokeWidth="1.4" />
          <CanalPlants bankY={bankY} />
        </g>
      )}

      {hasWaterFill && (
        <g clipPath={`url(#${clipId})`}>
          <g className="water-level-position">
            <rect x={left} y="0" width={right - left} height={bottom - top} fill={`url(#${waterFillId})`} />
            <path className="water-ripple water-ripple-front" d={"M0 6" + SURFACE_WAVE} />
            <path className="water-ripple water-ripple-back" d={"M0 15" + REFLECTION_WAVE} />
            <path className="water-ripple water-ripple-soft" d={"M0 24" + REFLECTION_WAVE} />
            <path className="water-glints" d={WATER_GLINTS} />
            {wet && <RainSurfaceRipples left={hasChannel ? leftBank : left} right={hasChannel ? rightBank : right} />}
          </g>
        </g>
      )}

      {wet && (
        <g clipPath={`url(#${boundsId})`}>
          <WaterSceneRain left={left} right={right} top={12} bottom={bottom} />
        </g>
      )}

      <text className="water-axis-unit" x="12" y="22">{unit}</text>
      {scale.ticks.map((tick) => {
        const y = plotY(tick, scale);
        return (
          <g key={tick}>
            <path d={`M${left - 6} ${y} H${right}`} stroke="#a0c7d1" strokeOpacity={tick === 0 ? ".33" : ".16"} />
            <text x={left - 11} y={y} dy=".33em" textAnchor="end" className="water-axis-tick">{AXIS_FORMAT.format(tick)}</text>
          </g>
        );
      })}

      {references.map((reference) => {
        const y = plotY(reference.value, scale);
        return <path key={reference.value} d={`M${left} ${y} H${right}`} stroke={referenceStyle(reference).stroke} strokeDasharray="6 5" strokeWidth="1.6" />;
      })}

      {hasGap && (
        <g stroke="#d9eef0" strokeWidth="1.7" strokeLinecap="round">
          <path className="water-bank-gap" d={`M${GAP_X} 0 V1`} vectorEffect="non-scaling-stroke" />
          <path d={`M${GAP_X - 5} ${bankY} H${GAP_X + 5}`} />
        </g>
      )}

      <g transform={`translate(0 ${waterY})`}>
        <path d={`M${left} 0 H${right}`} stroke="#61d9fc" strokeOpacity=".23" strokeWidth="8" />
        <path d={`M${left} 0 H${right}`} stroke={WATER_LEVEL_STROKE} strokeWidth="2.7" />
        <circle cx={left} cy="0" r="4.7" fill="#a1efff" stroke="#162f42" strokeWidth="1.7" />
        {hasGap && <path d={`M${GAP_X - 5} 0 H${GAP_X + 5}`} stroke="#d9eef0" strokeWidth="1.7" strokeLinecap="round" />}
      </g>
      <LevelLabels markers={markers} />
    </svg>
  );
}

function BankReadout({ comparison, label }) {
  if (!comparison) return <p className="water-bank-readout">ไม่มีข้อมูลระดับตลิ่งสำหรับเปรียบเทียบ</p>;
  return (
    <p className="water-bank-readout" data-kind={comparison.kind}>
      <MoveVertical size={17} aria-hidden="true" />
      {comparison.kind === "level" ? <strong>ระดับน้ำเสมอ{label}</strong> : (
        <span>{comparison.kind === "below" ? "ต่ำกว่า" : "สูงกว่า"}{label} <strong>{formatNumber(comparison.distance)} ม.</strong></span>
      )}
    </p>
  );
}

function RainReadout({ rain }) {
  const { kind, station } = rain;
  return (
    <div className="water-weather" data-weather={kind}>
      <CloudRain size={19} aria-hidden="true" />
      <div>
        <p className="water-weather-title">
          ฝนสะสม 1 ชม.
          {station && <strong>{formatNumber(station.hour1, 1)} มม.</strong>}
        </p>
        {station ? (
          <p>{station.name} · {formatNumber(station.distance, 2)} กม.<br />ตรวจวัด {formatDate(station.measuredAt)}</p>
        ) : <p>{kind === "loading" ? "กำลังโหลดข้อมูลฝน" : "ไม่มีข้อมูลฝนล่าสุดใกล้จุดวัด"}</p>}
      </div>
    </div>
  );
}

export function WaterProfile({ station, sceneRain, rainfall, now }) {
  const [paused, setPaused] = useState(false);
  const profile = buildWaterProfile(station);
  if (!profile) return <EmptyState title="ไม่มีระดับน้ำสำหรับแสดงภาพ" />;

  const stations = rainfall.filter(({ dataStatus }) => dataStatus === "fresh");
  const hourlyRain = getProfileRain({ data: { value: { stations } } }, station, now);
  const wet = sceneRain?.isRaining === true;
  const hasWaterFill = isNumber(station.bank) && isNumber(station.bed)
    && station.bank > station.bed && profile.waterLevel > station.bed;
  const canMove = hasWaterFill || wet;
  const unit = elevationUnit(station);
  const bankLabel = station.bankLabel ?? "ตลิ่ง";
  const stale = station.dataStatus === "stale";
  const sectionKey = [station.id, profile.scale.min, profile.scale.max, station.bank, station.bed].join(":");

  return (
    <figure className="water-figure">
      <WaterSection
        key={sectionKey}
        profile={profile}
        bank={station.bank}
        bankLabel={bankLabel}
        bed={station.bed}
        unit={unit}
        weather={sceneRain?.kind}
        motion={canMove && !paused}
        waterMotion={hasWaterFill && !paused}
        hasWaterFill={hasWaterFill}
      />
      <div className="water-profile-readout">
        <p className="water-readout-label">{stale ? "ระดับน้ำจากข้อมูลเก่า" : "ระดับน้ำตรวจวัดล่าสุด"}</p>
        <div className="reading">
          <strong>{formatNumber(profile.waterLevel)}</strong><span>{unit}</span>
        </div>
        {!stale && <BankReadout comparison={profile.bankComparison} label={bankLabel} />}
        {profile.references.length > 0 && (
          <dl className="water-reference-list">
            {profile.references.map((reference) => (
              <div key={reference.value}>
                <dt>
                  <span className="water-reference-mark" style={{ "--reference-color": referenceStyle(reference).mark }} />
                  {reference.kinds.map((kind) => referenceLabel(kind, bankLabel)).join(" / ")}
                </dt>
                <dd>{formatNumber(reference.value)} <small>{unit}</small></dd>
              </div>
            ))}
          </dl>
        )}
        <RainReadout rain={hourlyRain} />
      </div>
      <figcaption className="water-profile-caption">
        <span>เส้นสีฟ้าแสดงค่าตรวจวัด · คลื่นและเม็ดฝนเป็นภาพประกอบ</span>
        {canMove && (
          <Button className="water-motion-control" onClick={() => setPaused(!paused)}>
            {paused ? <Play size={15} aria-hidden="true" /> : <Pause size={15} aria-hidden="true" />}
            {paused ? "เปิดการเคลื่อนไหว" : "พักการเคลื่อนไหว"}
          </Button>
        )}
      </figcaption>
    </figure>
  );
}
