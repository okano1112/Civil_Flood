import { useId } from "react";
import { FRONT_GATE } from "./campusSurvey";
import "./gate-profile.css";

export function GateProfile({ streetDepthMm, crestMm, insideDepthMm, paused }) {
  const id = useId();
  const { roadMm, insideMm } = FRONT_GATE;
  const outside = roadMm + streetDepthMm;
  const head = outside - crestMm;
  const overflow = head > 0;
  const inside = insideMm + (overflow ? insideDepthMm : 0);
  const status = head === 0 ? "น้ำเสมอสัน" :
    `${overflow ? "น้ำล้นสัน" : "น้ำต่ำกว่าสัน"} ${(Math.abs(head) / 10).toFixed(1)} ซม.`;

  // One vertical scale for all levels. The horizontal shape is schematic.
  const range = Math.max(500, crestMm - insideMm, outside - insideMm, inside - insideMm);
  const y = (level) => 70 - (level - insideMm) * 54 / range;
  const road = y(roadMm);
  const crest = y(crestMm);
  const yard = y(insideMm);
  const ground = `M0 ${road}H82 C114 ${road} 118 ${crest} 150 ${crest}
    C182 ${crest} 186 ${yard} 218 ${yard} H300`;
  const water = `M0 ${y(outside)}H150` + (overflow
    ? ` C182 ${y(outside)} 186 ${y(inside)} 218 ${y(inside)} H300` : "");
  const points = [["ถนนพหลโยธิน", roadMm], ["สันสมมติ", crestMm], ["ถนนด้านใน", insideMm]];

  return (
    <figure className="gate-profile" aria-label="หน้าตัดประตูหน้าใกล้อาคาร 2" data-paused={paused}>
      <strong>{status}</strong>
      <svg viewBox="0 0 300 80" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <linearGradient id={id + "-water"} x2="0" y2="1">
            <stop stopColor="#65daec" />
            <stop offset="1" stopColor="#1081c1" />
          </linearGradient>
          <pattern id={id + "-soil"} patternUnits="userSpaceOnUse" width="8" height="8">
            <rect width="8" height="8" fill="#e1d7c5" />
            <path d="M0 8L8 0" stroke="#beae92" />
          </pattern>
        </defs>
        {streetDepthMm > 0 && (
          <path d={`${water} V80 H0Z`} fill={`url(#${id}-water)`} stroke="#08739c" strokeWidth="1.6" />
        )}
        <path d={`${ground} V80 H0Z`} fill={`url(#${id}-soil)`} />
        <path d={ground} fill="none" stroke="#454952" strokeWidth="4" />
        <path d={`M0 ${crest}H300`} stroke="#7d4418" strokeWidth="1.4" strokeDasharray="5 4" />
        {points.map(([name, level], index) => (
          <circle key={name} cx={50 + index * 100} cy={y(level)} r="4" fill={index === 1 ? "#ffce54" : "white"}
            stroke="#102f46" strokeWidth="2" />
        ))}
        {overflow && (
          <g transform={`translate(150 ${y(outside) - 9})`}>
            <path className="gate-profile-flow" d="M-20 0H20M13 -5L20 0L13 5" fill="none"
              stroke="#075171" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
          </g>
        )}
      </svg>
      <figcaption>
        {points.map(([name, level]) => (
          <span key={name}>{name}<b>{(level / 1000).toFixed(3)} ม.</b></span>
        ))}
      </figcaption>
    </figure>
  );
}
