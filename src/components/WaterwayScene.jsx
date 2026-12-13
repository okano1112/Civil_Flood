import { useId, useState } from "react";
import { Clock3, CloudRain, Moon, Pause, Play, Sun } from "lucide-react";
import { BANGKOK_RAIN } from "@/data-sources";
import { isDaylight } from "@/lib/daylight";
import { elevationUnit, formatDate, formatNumber, isNumber } from "@/lib/format";
import { buildWaterProfile } from "@/lib/waterProfile";
import { RainSurfaceRipples, WaterSceneRain } from "./WaterSceneRain";
import { WaterwayBackdrop } from "./WaterwayBackdrop";
import "./waterway-scene.css";

const BANK_Y = 260;
const SCALE_HEIGHT = 151;
const SCENE_WIDTH = 960;
const SCENE_HEIGHT = 470;
const WAVE_LAYERS = [
  { layer: "back", period: 300, amplitude: 5, baseline: 0 },
  { layer: "front", period: 240, amplitude: 6, baseline: 7 },
].map(({ layer, period, amplitude, baseline }) => {
  const start = -40;
  const half = period / 2;
  const handle = half / 3;
  const height = amplitude * 2;
  const cycle = `c${handle} 0 ${handle * 2} ${height} ${half} ${height}s${handle * 2} ${-height} ${half} ${-height}`;
  // Keep a full extra cycle beyond the viewport so the fill reaches both edges throughout the animation.
  const cycles = Math.ceil((SCENE_WIDTH + period - start) / period);
  const path = `M${start} ${baseline - amplitude}${cycle.repeat(cycles)}V${SCENE_HEIGHT}H${start}Z`;
  return { layer, period, path };
});
const RULER_FORMAT = new Intl.NumberFormat("en", { maximumFractionDigits: 2, useGrouping: false });
const BANGKOK_TIME = new Intl.DateTimeFormat("th-TH", {
  hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "Asia/Bangkok",
});
const STARS = [[38, 30], [100, 21], [320, 35], [365, 83], [460, 30], [548, 63], [602, 24], [760, 35], [900, 47]];

function sceneScale(profile, bank) {
  const { min, max, ticks } = profile.scale;
  const anchor = isNumber(bank) ? bank : min / 2 + max / 2;
  const radius = Math.max(anchor / 2 - min / 2, max / 2 - anchor / 2);
  const y = (level) => BANK_Y - ((level / 2 - anchor / 2) / radius) * SCALE_HEIGHT;
  return { y, ticks, rulerTop: y(max) - 22, rulerBottom: y(min) + 22 };
}

function Embankment({ wall, pattern, river }) {
  return (
    <g>
      <rect y={BANK_Y} width="960" height="210" fill={`url(#${wall})`} />
      <rect y={BANK_Y} width="960" height="210" fill={`url(#${pattern})`} />
      <path d="M0 260H960" stroke="var(--pavement)" strokeWidth="10" />
      <path d="M0 266H960" stroke="#122c3c" strokeOpacity=".44" strokeWidth="2" />
      {!river && (
        <path d="M0 248H438m150 0H824M0 253H438m150 0H824M18 248v12m37-12v12m37-12v12m37-12v12m37-12v12m37-12v12m37-12v12m37-12v12m37-12v12m37-12v12m37-12v12m37-12v12m170-12v12m37-12v12m37-12v12m37-12v12m37-12v12m37-12v12m37-12v12" fill="none" stroke="var(--rail)" strokeWidth="2" />
      )}
    </g>
  );
}

function WaterwayDrawing({ profile, bank, river, day, raining, moving }) {
  const id = useId();
  const sky = `${id}-sky`;
  const glow = `${id}-glow`;
  const backWater = `${id}-water-back`;
  const frontWater = `${id}-water-front`;
  const wall = `${id}-wall`;
  const pattern = `${id}-pattern`;
  const ripples = `${id}-ripples`;
  const scale = profile && sceneScale(profile, bank);
  const waterY = scale ? scale.y(profile.waterLevel) : null;
  const hasBank = isNumber(bank);
  const title = river ? "ภาพประกอบแม่น้ำเจ้าพระยาบริเวณปากคลองตลาด" : "ภาพประกอบคลองบางบัวและมหาวิทยาลัยศรีปทุม";

  return (
    <svg className="waterway-drawing" viewBox={`0 0 ${SCENE_WIDTH} ${SCENE_HEIGHT}`} role="img" aria-labelledby={`${id}-title`} data-day={day} data-raining={raining} data-moving={moving}>
      <title id={`${id}-title`}>{title}</title>
      <defs>
        <linearGradient id={sky} x2="0%" y2="100%">
          <stop stopColor="var(--sky-top)" /><stop offset="1" stopColor="var(--sky-bottom)" />
        </linearGradient>
        <radialGradient id={glow}>
          <stop stopColor="var(--sun)" stopOpacity=".48" /><stop offset="1" stopColor="var(--sun)" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={wall} x2="0%" y2="100%">
          <stop stopColor="var(--wall-top)" /><stop offset="1" stopColor="#253948" />
        </linearGradient>
        <linearGradient id={backWater} gradientUnits="userSpaceOnUse" x2="0" y2="230">
          <stop stopColor="var(--water-top)" /><stop offset=".42" stopColor="var(--water-middle)" /><stop offset="1" stopColor="#14354d" />
        </linearGradient>
        <linearGradient id={frontWater} gradientUnits="userSpaceOnUse" x2="0" y2="230">
          <stop stopColor="var(--water-front)" /><stop offset=".42" stopColor="var(--water-middle)" /><stop offset="1" stopColor="#14354d" />
        </linearGradient>
        <pattern id={pattern} width="84" height="36" patternUnits="userSpaceOnUse">
          <path d="M0 0H84M42 0V36" fill="none" stroke="#d7dfe0" strokeOpacity=".17" />
        </pattern>
        <pattern id={ripples} width="240" height="78" patternUnits="userSpaceOnUse">
          <path className="waterway-glints" d="M8 16h27m5 0h9m37 13h37m36-18h22m16 12h34M24 54h38m6 0h12m22 9h32m24-16h24m29 16h19" />
        </pattern>
      </defs>
      <rect width="960" height="470" fill={`url(#${sky})`} />
      {!raining && (
        <>
          {!day && <g fill="#dcefff" opacity=".72">{STARS.map(([x, y], i) => <circle key={x} cx={x} cy={y} r={i % 2 === 0 ? 1.55 : 1} />)}</g>}
          <circle cx="807" cy="73" r="70" fill={`url(#${glow})`} />
          <circle cx="807" cy="73" r="23" fill="var(--sun)" />
        </>
      )}
      <WaterwayBackdrop river={river} />

      {hasBank ? <Embankment wall={wall} pattern={pattern} river={river} /> : <rect y={BANK_Y} width="960" height="210" fill="#192f41" />}
      {scale && (
        <g className="waterway-surface" style={{ "--water-y": `${waterY}px` }}>
          {WAVE_LAYERS.map(({ layer, period, path }) => (
            <path
              key={layer}
              className={`waterway-wave waterway-wave-${layer}`}
              d={path}
              fill={`url(#${layer === "back" ? backWater : frontWater})`}
              style={{ "--current-travel": `-${period}px` }}
            />
          ))}
          <rect className="waterway-flow" y="45" width="1200" height="160" fill={`url(#${ripples})`} />
          {raining && <RainSurfaceRipples left={0} right={860} />}
        </g>
      )}
      {raining && <WaterSceneRain left={0} right={960} top={0} bottom={waterY ?? 470} />}
      {scale && (
        <>
          <rect x="867" y={scale.rulerTop} width="93" height={scale.rulerBottom - scale.rulerTop} rx="13" fill="#102b40" opacity=".87" />
          <path d={`M882 ${scale.rulerTop + 12}V${scale.rulerBottom - 12}`} stroke="#bbd9e7" strokeOpacity=".54" />
          {scale.ticks.map((tick) => (
            <g key={tick}>
              <path d={`M882 ${scale.y(tick)}H896`} stroke="#bbd9e7" strokeOpacity=".7" />
              <text className="waterway-tick" x="905" y={scale.y(tick)} dy=".32em">{RULER_FORMAT.format(tick)}</text>
            </g>
          ))}
          {hasBank && <path d={`M0 ${BANK_Y}H883`} stroke="#ffddab" strokeWidth="2.5" strokeDasharray="7 6" />}
          <g className="waterway-surface waterway-level-marker" style={{ "--water-y": `${waterY}px` }}>
            <path d="M764 0H882" stroke="#9bedfa" strokeWidth="2.5" />
            <circle cx="882" cy="0" r="5.5" fill="#aff4ff" stroke="#102b40" strokeWidth="2" />
          </g>
        </>
      )}
    </svg>
  );
}

function BankComparison({ comparison, label }) {
  if (!comparison) return null;
  if (comparison.kind === "level") return <p>ระดับน้ำเสมอ{label}</p>;
  return <p>{comparison.kind === "below" ? "ต่ำกว่า" : "สูงกว่า"}{label} <strong>{formatNumber(comparison.distance)} ม.</strong></p>;
}

function RainReading({ rain }) {
  if (!rain) return null;
  if (rain.kind === "loading") return <p>กำลังโหลดข้อมูลฝนใกล้สถานี</p>;
  if (rain.kind === "unavailable") return <p>ไม่มีข้อมูลฝนล่าสุดใกล้สถานี</p>;

  return (
    <p className="waterway-rain-reading">
      ฝนสะสม 5 นาที {formatNumber(rain.mm, 1)} มม. · {rain.name} · ตรวจวัด {formatDate(rain.measuredAt)} น. ·{" "}
      <a href={BANGKOK_RAIN.pageUrl} target="_blank" rel="noreferrer">สำนักการระบายน้ำ กทม.</a>
    </p>
  );
}

export function WaterwayScene({ station, river = false, rain, now }) {
  const day = isDaylight(now, station);
  const [paused, setPaused] = useState(false);
  const profile = buildWaterProfile({ waterLevel: station.waterLevel, bank: station.bank });
  const raining = rain?.isRaining === true;
  const canMove = Boolean(profile) || raining;
  const unit = elevationUnit(station);
  const bankLabel = station.bankLabel ?? "ตลิ่ง";
  const reportedBank = station.bankLevel ?? station.leftBankLevel ?? station.rightBankLevel;
  const stale = station.dataStatus === "stale";

  return (
    <figure className="waterway-scene">
      <div className="waterway-heading">
        <div>
          <h2>{isNumber(station.bank) ? `ระดับน้ำเทียบ${bankLabel}` : "ระดับน้ำตรวจวัด"}</h2>
          <p className="waterway-date"><Clock3 size={16} aria-hidden="true" /> {isNumber(station.measuredAt) ? `ตรวจวัด ${formatDate(station.measuredAt)} น.` : "ไม่มีเวลาตรวจวัด"}</p>
        </div>
        <div className="waterway-reading">
          {profile ? <p><strong className="waterway-value">{formatNumber(profile.waterLevel)}</strong> {unit}</p> : <p className="waterway-missing">ไม่มีข้อมูลระดับน้ำ</p>}
          {station.online === false && <p className="waterway-outage">สถานีหยุดส่งข้อมูล</p>}
          {stale ? <p className="waterway-outage">ข้อมูลเก่า</p> : <BankComparison comparison={profile?.bankComparison} label={bankLabel} />}
        </div>
      </div>
      <WaterwayDrawing profile={profile} bank={station.bank} river={river} day={day} raining={raining} moving={canMove && !paused} />
      <figcaption className="waterway-caption">
        <div>
          <div className="waterway-legend">
            {profile && <span><i aria-hidden="true" /> ระดับน้ำ</span>}
            {isNumber(reportedBank) ? (
              <span>{isNumber(station.bank) && <i className="waterway-bank-mark" aria-hidden="true" />} {bankLabel} {formatNumber(reportedBank)} {unit}</span>
            ) : <span>ไม่มีข้อมูลระดับตลิ่ง</span>}
          </div>
          <RainReading rain={rain} />
          <p>ภาพประกอบพื้นที่และการเคลื่อนไหวของคลื่น · {station.verticalDatum === "MSL" ? "ม.รทก. คือเมตรเทียบระดับน้ำทะเลปานกลาง" : "ต้นทางไม่ระบุระดับอ้างอิง"}</p>
        </div>
        <div className="waterway-controls">
          <span className="waterway-live-state">
            {day ? <Sun size={16} aria-hidden="true" /> : <Moon size={16} aria-hidden="true" />}
            {day ? "กลางวัน" : "กลางคืน"} · {BANGKOK_TIME.format(now)} น.
          </span>
          {raining && <span className="waterway-live-state"><CloudRain size={16} aria-hidden="true" /> พบฝนช่วงล่าสุด</span>}
          {canMove && (
            <button className="waterway-motion-control" type="button" onClick={() => setPaused((previous) => !previous)}>
              {paused ? <Play size={16} aria-hidden="true" /> : <Pause size={16} aria-hidden="true" />} {paused ? "เล่นภาพเคลื่อนไหว" : "หยุดภาพเคลื่อนไหว"}
            </button>
          )}
        </div>
      </figcaption>
    </figure>
  );
}
