import { useId, useState } from "react";
import { Clock3, CloudRain, Moon, Pause, Play, Sun } from "lucide-react";
import { BANGKOK_RAIN } from "@/data-sources";
import { isDaylight } from "@/lib/daylight";
import { elevationUnit, formatDate, formatNumber, isNumber } from "@/lib/format";
import { buildWaterProfile, layoutWaterProfileLabels } from "@/lib/waterProfile";
import { RainSurfaceRipples, WaterSceneRain } from "./WaterSceneRain";
import { BangBuaPanorama, WaterwayBackdrop } from "./WaterwayBackdrop";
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
  const id = useId();
  return (
    <g>
      <defs>
        <pattern id={id} width="104" height="210" y={BANK_Y} patternUnits="userSpaceOnUse">
          <path d="M0 0H104V210H0Z" fill="none" stroke="#1a3439" strokeWidth="3" opacity=".65" />
          <path d="M5 0V210M52 0V210" stroke="#f4d6ad" opacity=".26" strokeWidth="2" />
          <path d="M8 0H30L20 12L18 41L14 22L9 25ZM81 0H95L91 37L87 13L84 27Z" fill="#324836" opacity=".13" />
          <path d="M49 0H53V210H49ZM0 60H104V65H0Z" fill="#20363a" opacity=".24" />
          <path d="M0 64H104M0 119H104" stroke="#f9efcf" opacity=".38" />
          <circle cx="19" cy="36" r="3" fill="#293e42" />
          <circle cx="19" cy="36" r="4" stroke="#ddd9be" strokeOpacity=".52" fill="none" />
        </pattern>
        <filter id={id + "-roughness"} colorInterpolationFilters="sRGB">
          <feTurbulence baseFrequency=".47" type="fractalNoise" numOctaves="2" stitchTiles="stitch" />
          <feColorMatrix type="saturate" values="0" />
        </filter>
      </defs>
      <rect y={BANK_Y} width="960" height="210" fill={`url(#${wall})`} />
      <rect y={BANK_Y} width="960" height="210" fill={`url(#${river ? pattern : id})`} />
      {!river && <rect y={BANK_Y} width="960" height="210" filter={`url(#${id}-roughness)`} opacity=".28" />}
      <path d="M0 260H960" stroke="var(--pavement)" strokeWidth="10" />
      <path d="M0 266H960" stroke="#122c3c" strokeOpacity=".44" strokeWidth="3" />
      {!river && [-7, 144, 347, 514, 793].map((x, i) => (
        <g key={x} transform={`translate(${x} 256) scale(${[.83, .4, .64, .52, .75][i]})`}>
          <path d="M-8 1Q7-12 14-2Q24-15 30-6Q43-16 48-3Q59-9 67 1L52 3L48 10L36 6L27 15L19 5L11 10L5 5Z" fill="var(--tree)" />
          <path d="M-4 1Q5-6 13-4Q19-16 30-6Q43-12 47-4Q54-10 59 0L50-1L41 7L31-2L17 6Z" fill="var(--tree2)" />
          <path d="M14 3Q10 13 17 20T18 43M40 2Q50 14 42 29" stroke="var(--tree)" fill="none" strokeWidth="2" />
          <path d="M17 22q-14-2-11-10 10 1 11 10M17 30q3-14 11-11-2 9-11 11M43 19q3-14 13-10-3 8-13 10M18 43q-9-4-8-12 9 3 8 12" fill="var(--tree2)" />
        </g>
      ))}
    </g>
  );
}

function CanalReflection({ day }) {
  const id = useId();
  return (
    <g pointerEvents="none" aria-hidden="true">
      <defs>
        <filter id={id} x="-5%" y="-10%" width="110%" height="120%" colorInterpolationFilters="sRGB">
          <feTurbulence type="fractalNoise" baseFrequency=".012 .24" numOctaves="2" result="ripples" />
          <feDisplacementMap in="SourceGraphic" in2="ripples" scale="38" xChannelSelector="R" yChannelSelector="B" />
        </filter>
        <linearGradient id={id + "-fade"} gradientUnits="userSpaceOnUse" x2="0" y2="214">
          <stop offset=".2" stopColor="white" />
          <stop offset="1" stopColor="white" stopOpacity="0" />
        </linearGradient>
        <mask id={id + "-mask"}>
          <rect width="960" height="214" fill={`url(#${id}-fade)`} />
        </mask>
      </defs>
      <g filter={`url(#${id})`} mask={`url(#${id}-mask)`}>
        <BangBuaPanorama width="960" height="210" night={!day} preserveAspectRatio="none"
          transform="translate(0 221) scale(1 -1)" opacity={day ? ".31" : ".1"} />
        {!day && [77, 269, 479, 723].map((x) => (
          <path key={x} d={`M${x} 22v91`} stroke="#ffd07c" strokeWidth="7" opacity=".68" />
        ))}
      </g>
      <path d="M0 9Q140 0 271 9T581 9T898 9T1201 9" stroke="#b0e8de" strokeOpacity=".61" strokeWidth="2" fill="none" />
    </g>
  );
}

function CanalLevels({ bank, bankLabel, waterY, waterLevel }) {
  const markers = [{ name: "ระดับน้ำ", value: waterLevel, y: waterY, ink: "#A1FAFF" }];
  if (isNumber(bank)) markers.push({ name: bankLabel, value: bank, y: BANK_Y, ink: "#FFE4A5" });
  const labels = layoutWaterProfileLabels(markers, { top: 100, bottom: 420, gap: 57 });
  return (
    <g className="canal-levels">
      {labels.map(({ name, value, y, ink, labelY }) => (
        <g key={name}>
          <path d={`M816 ${labelY}L856 ${y}H882`} stroke="#103749" strokeWidth="6" fill="none" />
          <path d={`M816 ${labelY}L856 ${y}H882`} stroke={ink} strokeWidth="2.5" fill="none" />
          <circle cx="882" cy={y} r="5.5" fill={ink} stroke="#102b40" strokeWidth="2" />
          <rect x="561" y={labelY - 24} width="258" height="48" rx="10" fill="#092737" fillOpacity=".94" stroke={ink} strokeWidth="1.5" />
          <text x="576" y={labelY} dy=".33em" fill={ink}>{name}</text>
          <text x="803" y={labelY} dy=".33em" textAnchor="end" fill="#FFF">{formatNumber(value)}</text>
        </g>
      ))}
    </g>
  );
}

function WaterwayDrawing({ profile, bank, bankLabel, river, day, raining, moving }) {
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
  const top = river ? 0 : -60;
  const hasBank = isNumber(bank);
  const title = river ? "ภาพประกอบแม่น้ำเจ้าพระยาบริเวณปากคลองตลาด" : "ภาพประกอบคลองบางบัวและมหาวิทยาลัยศรีปทุม";

  return (
    <svg className="waterway-drawing" viewBox={`0 ${top} ${SCENE_WIDTH} ${SCENE_HEIGHT - top}`} data-canal={!river} role="img" aria-labelledby={`${id}-title`} data-day={day} data-raining={raining} data-moving={moving}>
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
      <rect y={top} width="960" height={SCENE_HEIGHT - top} fill={`url(#${sky})`} />
      {river && !raining && (
        <>
          {!day && <g fill="#dcefff" opacity=".72">{STARS.map(([x, y], i) => <circle key={x} cx={x} cy={y} r={i % 2 === 0 ? 1.55 : 1} />)}</g>}
          <circle cx="807" cy="73" r="70" fill={`url(#${glow})`} />
          <circle cx="807" cy="73" r="23" fill="var(--sun)" />
        </>
      )}
      <WaterwayBackdrop river={river} day={day} raining={raining} />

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
          {!river && <CanalReflection day={day} />}
          <rect className="waterway-flow" y="33" width="1200" height="160" fill={`url(#${ripples})`} />
          {raining && <RainSurfaceRipples left={0} right={860} />}
        </g>
      )}
      {raining && <WaterSceneRain left={0} right={960} top={top} bottom={waterY ?? 470} />}
      {scale && (
        <>
          <rect x="867" y={scale.rulerTop} width="93" height={scale.rulerBottom - scale.rulerTop} rx="13" fill="#102b40" opacity=".87" />
          <path d={`M882 ${scale.rulerTop + 12}V${scale.rulerBottom - 12}`} stroke="#bbd9e7" strokeOpacity=".54" />
          {scale.ticks.map((tick) => (
            <g key={tick}>
              <path d={`M882 ${scale.y(tick)}H896`} stroke="#bbd9e7" strokeOpacity=".7" />
              <text className="waterway-tick" x="953" y={scale.y(tick)} dy=".32em" textAnchor="end">{RULER_FORMAT.format(tick)}</text>
            </g>
          ))}
          {hasBank && !river && <path d={`M0 ${BANK_Y}H883`} stroke="#493923" strokeWidth="5" strokeDasharray="7 6" opacity=".65" />}
          {hasBank && <path d={`M0 ${BANK_Y}H883`} stroke="#ffddab" strokeWidth="2.5" strokeDasharray="7 6" />}
          {river ? <g className="waterway-surface waterway-level-marker" style={{ "--water-y": `${waterY}px` }}>
            <path d="M764 0H882" stroke="#9bedfa" strokeWidth="2.5" />
            <circle cx="882" cy="0" r="5.5" fill="#aff4ff" stroke="#102b40" strokeWidth="2" />
          </g> : <CanalLevels bank={bank} bankLabel={bankLabel} waterY={waterY} waterLevel={profile.waterLevel} />}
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
      <WaterwayDrawing profile={profile} bank={station.bank} bankLabel={bankLabel} river={river} day={day} raining={raining} moving={canMove && !paused} />
      <figcaption className="waterway-caption">
        <div>
          <div className="waterway-legend">
            {profile && <span><i aria-hidden="true" /> ระดับน้ำ</span>}
            {isNumber(reportedBank) ? (
              <span>{isNumber(station.bank) && <i className="waterway-bank-mark" aria-hidden="true" />} {bankLabel} {formatNumber(reportedBank)} {unit}</span>
            ) : <span>ไม่มีข้อมูลระดับตลิ่ง</span>}
          </div>
          <RainReading rain={rain} />
          <p>{river ? "ภาพประกอบพื้นที่และการเคลื่อนไหวของคลื่น" : "ภาพประกอบบรรยากาศชุมชนคลองบางบัว"} · {station.verticalDatum === "MSL" ? "ม.รทก. คือเมตรเทียบระดับน้ำทะเลปานกลาง" : "ต้นทางไม่ระบุระดับอ้างอิง"}</p>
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
