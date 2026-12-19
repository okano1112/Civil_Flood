import { useId, useState } from "react";
import { CloudRain, MoveVertical, Pause, Play } from "lucide-react";
import { elevationUnit, formatDate, formatNumber, isNumber } from "@/lib/format";
import { buildWaterProfile, layoutWaterProfileLabels } from "@/lib/waterProfile";
import { getProfileRain } from "@/lib/waterProfileRain";
import { EmptyState } from "./Monitoring";
import { Button } from "./ui/button";
import { CanalSection } from "./CanalSection";
import { WaterSceneRain } from "./WaterSceneRain";

const PLOT = { left: 67, right: 606, top: 135, bottom: 408 };
const GAP_X = 248;
const LABEL = { anchor: 339, left: 372, right: 596, height: 34, top: 120, bottom: 390, gap: 39 };
const WATER_LEVEL_STROKE = "#8df3ff";
const REFERENCES = {
  bank: { label: "ตลิ่ง", stroke: "#c4f1b2", mark: "#526879" },
  warning: { label: "เฝ้าระวัง", stroke: "#f9c078", mark: "#985216" },
  critical: { label: "วิกฤต", stroke: "#fd9ab1", mark: "#a8294e" },
  bed: { label: "ท้องคลอง", stroke: "#e0cdbb", mark: "#526879" },
};
const AXIS_FORMAT = new Intl.NumberFormat("en", { maximumFractionDigits: 2, useGrouping: false });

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

function LevelLabels({ markers }) {
  return (
    <g aria-hidden="true" className="water-level-labels">
      {markers.map(({ kind, y, labelY, stroke, name, value }) => (
        <g key={kind}>
          <path d={`M${LABEL.anchor} ${y} L${LABEL.left - 7} ${labelY} H${LABEL.left}`} fill="none" stroke="#152e39" strokeWidth="4" />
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

function WaterSection({ profile, bank, bankLabel, bed, unit, weather, motion, waterMotion }) {
  const id = useId();
  const boundsId = id + "-scene";
  const titleId = id + "-title";
  const descriptionId = id + "-description";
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
  const { left, right, bottom } = PLOT;

  return (
    <svg
      className="water-profile"
      viewBox="0 0 620 426"
      role="img"
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      data-weather={weather}
      data-motion={motion}
      data-water-motion={waterMotion}
      style={{
        "--bank-y": `${bankY ?? waterY}px`,
        "--bank-gap": waterY - (bankY ?? waterY),
      }}
    >
      <title id={titleId}>หน้าตัดคลองบางบัว</title>
      <desc id={descriptionId}>{markers.map(({ name, value }) => `${name} ${formatNumber(value)} ${unit}`.trim()).join(" · ")}</desc>
      <defs>
        <clipPath id={boundsId}><rect x={left} y="10" width={right - left} height={bottom - 10} rx="11" /></clipPath>
      </defs>

      <g clipPath={`url(#${boundsId})`}>
        {hasChannel ? (
          <CanalSection
            left={left} right={right} top={10} bottom={bottom}
            bankY={bankY} bedY={bedY} waterY={waterY} wet={wet}
            inset={60} labelSpace={195}
          />
        ) : (
          <rect x={left} y="10" width={right - left} height={bottom - 10} fill="#1c4558" />
        )}
        {wet && <WaterSceneRain left={left} right={right} top={12} bottom={waterY} />}
      </g>

      <text className="water-axis-unit" x="12" y="34">{unit}</text>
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
        return (
          <g key={reference.value} strokeDasharray="7 5">
            <path d={`M${left} ${y} H${LABEL.anchor}`} stroke="#162d39" strokeWidth="4" strokeOpacity=".72" />
            <path d={`M${left} ${y} H${LABEL.anchor}`} stroke={referenceStyle(reference).stroke} strokeWidth="2" />
          </g>
        );
      })}

      {hasGap && (
        <g stroke="#d9eef0" strokeWidth="1.7" strokeLinecap="round">
          <path className="water-bank-gap" d={`M${GAP_X} 0 V1`} vectorEffect="non-scaling-stroke" />
          <path d={`M${GAP_X - 5} ${bankY} H${GAP_X + 5}`} />
        </g>
      )}

      <g transform={`translate(0 ${waterY})`}>
        <path d={`M${left} 0 H${LABEL.anchor}`} stroke="#094d67" strokeOpacity=".85" strokeWidth="6" />
        <path d={`M${left} 0 H${LABEL.anchor}`} stroke={WATER_LEVEL_STROKE} strokeWidth="2.7" />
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

function RainReadout({ rain, simulated }) {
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
          <p>{station.name} · {formatNumber(station.distance, 2)} กม.<br />{simulated ? "ทดสอบ" : "ตรวจวัด"} {formatDate(station.measuredAt)}</p>
        ) : <p>{kind === "loading" ? "กำลังโหลดข้อมูลฝน" : "ไม่มีข้อมูลฝนล่าสุดใกล้จุดวัด"}</p>}
      </div>
    </div>
  );
}

export function WaterProfile({ station, sceneRain, rainfall, now }) {
  const [paused, setPaused] = useState(false);
  const profile = buildWaterProfile(station);
  if (!profile) return <EmptyState title="ไม่มีระดับน้ำสำหรับแสดงภาพ" />;

  const stations = rainfall.filter(item => item.dataStatus === "fresh" && !!item.simulated === !!station.simulated);
  const testGauge = stations.find(item => item.simulated && Number.isFinite(item.hour1));
  const hourlyRain = getProfileRain({ data: { value: { stations: testGauge ? [testGauge] : stations } } },
    station, testGauge?.measuredAt ?? now);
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
      />
      <div className="water-profile-readout">
        <p className="water-readout-label">{station.simulated ? "ระดับน้ำทดสอบ" : stale ? "ระดับน้ำจากข้อมูลเก่า" : "ระดับน้ำตรวจวัดล่าสุด"}</p>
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
        <RainReadout rain={hourlyRain} simulated={!!testGauge} />
      </div>
      <figcaption className="water-profile-caption">
        <span>เส้นสีฟ้าแสดง{station.simulated ? "ค่าทดสอบ" : "ค่าตรวจวัด"} · รูปทรงคลองและสภาพแวดล้อมเป็นภาพประกอบ</span>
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
