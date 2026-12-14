import { useId } from "react";
import { BangBuaPanorama } from "./WaterwayBackdrop";
import { RainSurfaceRipples } from "./WaterSceneRain";

const SURFACE_WAVE = "M0 6" + " q18 -5 36 0 t36 0".repeat(10);
const REFLECTION_WAVE = "M0 15" + " q18 -3 36 0 t36 0".repeat(10);
const WATER_GLINTS = "M39 32h31m20 27h35m9-37h21m32 14h44m32-11h29m-92 26h15m36 16h38m35-28h27m28 22h19m43-22h31m26 17h22";

function CanalWalk({ x, y, width, flip }) {
  const posts = Math.max(2, Math.ceil(width / 29));
  const length = width - 8;
  return (
    <g transform={`translate(${x} ${y}) scale(${flip ? -1 : 1} 1)`}>
      <rect width={width + 3} height="9" fill="#a59e88" />
      <rect width={width + 3} height="4" fill="#f6e1be" />
      <path d={`M0 9H${width + 3}`} stroke="#594c3f" strokeWidth="2" />
      <g fill="none" stroke="#183e3f" strokeWidth="2.5" strokeLinecap="round">
        <path d={`M0 -24H${length}M0 -15H${length}M0 -7H${length}`} />
        {Array.from({ length: posts }, (_, i) => (
          <g key={i} transform={`translate(${length * (1 - i / posts)} 0)`}>
            <path d="M0 0v-25" strokeWidth="3.4" />
            <path d="M-2 -1h4" strokeWidth="3" />
          </g>
        ))}
        <path d={`M0 -25H${length}`} stroke="#9bbcb2" strokeWidth="1.2" />
      </g>
      <g transform={`translate(${width - 36} 0)`}>
        <path fill="#215849" d="M-34 1q-8-11-2-19l7 9q-1-16 6-23l5 20q8-18 14-15l-5 21q15-17 22-13L6-8q14-7 21-4L19 2Z" />
        <path fill="#65a744" d="M-32 0l-7-10q8 0 14 5l-1-16q10 3 11 14l7-11-1 10q16-9 18-3L4-5q15-4 18 3L11 3Z" />
        <path fill="#b3d971" d="M-20 1l-4-12 11 12m10-1q5-8 11-7L3 1Z" />
        <path fill="none" d="M-1 0Q4 4 2 12T8 26M12 1Q20 8 17 17" stroke="#336544" strokeWidth="2" />
        <path fill="#62994b" d="M3 12Q0 4-6 8q2 6 9 4m-1 5q7-10 10-4-6 6-10 4M18 8q3-8 8-4-3 6-8 4m-1 7q0-6-6-6 0 7 6 6" />
      </g>
    </g>
  );
}

// Horizontal dimensions are illustrative. Bank, bed and surface elevations all use the caller's scale.
export function CanalSection({ left, right, top, bottom, bankY, bedY, waterY, wet, inset, labelSpace = 0 }) {
  const id = useId();
  const width = right - left;
  const depth = bedY - bankY;
  // Crop the 3:1 scene around the campus at the left quarter, including at high water.
  const skyHeight = Math.max(bankY - top, width / 3);
  const skyWidth = 3 * skyHeight;
  const skyX = left - (skyWidth - width) / 4;
  const skyY = Math.max(bankY - skyHeight, top - skyHeight * 0.08);
  const a = left + inset;
  const b = right - inset - labelSpace;
  const slope = (b - a) * 0.16;
  const edge = `M${a} ${bankY}
    l5 ${depth * 0.36} l${slope - 12} ${depth * 0.53}
    Q${a + slope} ${bedY} ${a + slope + 15} ${bedY}
    H${b - slope - 15} Q${b - slope} ${bedY} ${b - slope + 7} ${bedY - depth * 0.11}
    L${b - 5} ${bankY + depth * 0.36} L${b} ${bankY}`;
  const soil = `${edge} H${right} V${bottom} H${left} V${bankY}Z`;
  const basin = `${edge} H${right} V${top} H${left} V${bankY}Z`;

  return (
    <g aria-hidden="true">
      <defs>
        <clipPath id={id + "-soil"}><path d={soil} /></clipPath>
        <clipPath id={id + "-basin"}><path d={basin} /></clipPath>
        <linearGradient id={id + "-air"} x2="0%" y2="100%">
          <stop stopColor="#afdded" />
          <stop offset="1" stopColor="#fff0c7" />
        </linearGradient>
        <linearGradient id={id + "-wall"} x2="0%" y2="100%">
          <stop stopColor="#786f5e" />
          <stop offset=".05" stopColor="#b7b4a1" />
          <stop offset=".32" stopColor="#718986" />
          <stop offset="1" stopColor="#355066" />
        </linearGradient>
        <pattern id={id + "-joints"} width="48" height="38" x={a} y={bankY} patternUnits="userSpaceOnUse">
          <path d="M1 0V38M0 37H48" stroke="#233e42" strokeWidth="2" opacity=".32" />
          <path d="M3 0V38M0 1H48" stroke="#fbecce" opacity=".45" />
          <circle cx="13" cy="14" r="2" fill="#344f52" />
        </pattern>
        <linearGradient id={id + "-fill"} gradientUnits="userSpaceOnUse" x2="0" y2={Math.max(12, bedY - waterY)}>
          <stop stopColor="#56d8cd" stopOpacity=".78" />
          <stop offset=".24" stopColor="#159aa6" stopOpacity=".95" />
          <stop offset=".68" stopColor="#146287" />
          <stop offset="1" stopColor="#0b3a5d" />
        </linearGradient>
        <pattern id={id + "-gravel"} width="69" height="47" patternUnits="userSpaceOnUse">
          <path d="M3 12l4-5 9 2 1 4-8 3zM35 22l8-2 5 3-3 5-10-1zM12 39l5-3 6 4-6 2zM57 4l4-2 3 4-6 1z" fill="#332928" opacity=".28" />
          <path d="M3 12l4-5 9 2M35 22l8-2 5 3M12 39l5-3 6 4" fill="none" stroke="#f1cca0" opacity=".35" />
          <circle cx="30" cy="8" r="1.5" fill="#ffe2af" opacity=".42" />
          <circle cx="61" cy="37" r="2" fill="#2c251f" opacity=".3" />
        </pattern>
      </defs>
      <rect x={left} y={top} width={width} height={bankY - top} fill={`url(#${id}-air)`} />
      <BangBuaPanorama x={skyX} y={skyY} width={skyWidth} height={skyHeight} />
      {wet && <rect x={left} y={top} width={width} height={bankY - top} fill="#142d47" opacity=".36" />}
      <rect x={left} y={bankY} width={width} height={depth} fill={`url(#${id}-wall)`} />
      <rect x={left} y={bankY} width={width} height={depth} fill={`url(#${id}-joints)`} />
      <g clipPath={`url(#${id}-soil)`}>
        <rect x={left} y={bankY} width={width} height={bottom - bankY} fill="#59473d" />
        <svg x={left} y={bankY} width={width} height={bottom - bankY} viewBox="0 0 500 100" preserveAspectRatio="none">
          <path fill="#8a6851" d="M0 0H500V82Q428 69 334 85T150 80T0 71Z" />
          <path fill="#b88a65" d="M0 0H500V52Q437 45 350 54T128 39T0 45Z" />
          <path fill="#856248" d="M0 0H500V21Q391 15 324 22T124 18T0 20Z" />
          <path fill="#3d5343" d="M0 0H500V8L0 10Z" />
        </svg>
        <rect x={left} y={bankY} width={width} height={bottom - bankY} fill={`url(#${id}-gravel)`} />
        <g fill="none" strokeLinejoin="round">
          <path d={edge} stroke="#3c4040" strokeWidth="30" />
          <path d={edge} stroke="#908f81" strokeWidth="24" />
          <path d={edge} stroke="#59615c" strokeWidth="24" strokeDasharray="1.5 23" />
          <path d={edge} stroke="#dbd6bf" strokeWidth="8" />
        </g>
      </g>
      <CanalWalk x={left} y={bankY} width={a - left} />
      <CanalWalk x={right} y={bankY} width={right - b} flip />
      {waterY < bedY && (
        <g clipPath={`url(#${id}-basin)`}>
          <g className="water-level-position" style={{ "--water-y": `${waterY}px` }}>
            <rect x={left} width={width} height={bottom - top} fill={`url(#${id}-fill)`} />
            <path className="water-ripple water-ripple-front" d={SURFACE_WAVE} />
            <path className="water-ripple water-ripple-back" d={REFLECTION_WAVE} />
            <path className="water-glints" d={WATER_GLINTS} />
            {wet && <RainSurfaceRipples left={a} right={b} />}
          </g>
        </g>
      )}
    </g>
  );
}
