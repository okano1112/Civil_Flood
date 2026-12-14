import { useId } from "react";
import { BANG_BUA_ART } from "@/config";

function Trees({ positions }) {
  return positions.map(([x, scale]) => (
    <g key={x} transform={`translate(${x} 259) scale(${scale})`}>
      <path d="M0 0V-39" stroke="#6e5f51" strokeWidth="5" />
      <ellipse cy="-44" rx="19" ry="26" fill="var(--tree)" />
      <ellipse cx="-11" cy="-36" rx="14" ry="17" fill="var(--tree2)" />
      <ellipse cx="10" cy="-40" rx="15" ry="19" fill="var(--tree)" />
    </g>
  ));
}

const LAMPS = [77, 269, 479, 723, 943];

// Keep the original wordmark and the building in the same coordinate system when cropped.
export function BangBuaPanorama({ tint, night, ...viewport }) {
  const { panorama, logo, sign } = BANG_BUA_ART;
  const width = 1536 * sign.width;
  const height = (width - 22) * 666 / 1113 + 20;
  return (
    <svg viewBox="0 0 1536 512" overflow="hidden" {...viewport}>
      <image href={panorama} width="1536" height="512" filter={tint} />
      <g transform={`translate(${1536 * sign.left} ${512 * sign.top}) skewY(-1.1)`}>
        <rect x="5" y="6" width={width} height={height} fill="#12273f" opacity=".5" />
        <rect y="3" width={width} height={height} fill="#8d959b" />
        <rect width={width} height={height} fill={night ? "#ced9eb" : "#fffdf8"} />
        <image href={logo} x="11" y="10" width={width - 22} height={height - 20} />
      </g>
    </svg>
  );
}

function BangBuaBackdrop({ day, raining }) {
  const id = useId();
  const tint = day
    ? ".46 .12 .04 0 .02  .06 .46 .12 0 .06  .04 .15 .52 0 .09  0 0 0 1 0"
    : ".12 .02 .01 0 .01  .03 .18 .08 0 .04  .04 .08 .40 0 .09  0 0 0 1 0";
  return (
    <g>
      <defs>
        <filter id={id + "-tint"} colorInterpolationFilters="sRGB">
          <feColorMatrix type="matrix" values={tint} />
        </filter>
        <radialGradient id={id + "-light"}>
          <stop stopColor="#fff2b0" stopOpacity=".97" />
          <stop offset=".26" stopColor="#ffc46c" stopOpacity=".5" />
          <stop offset="1" stopColor="#ffad49" stopOpacity="0" />
        </radialGradient>
      </defs>
      <BangBuaPanorama x="0" y="-60" width="960" height="320" night={!day}
        tint={day && !raining ? undefined : `url(#${id}-tint)`} />
      {!day && (
        <>
          <g fill="#ffe6a2" opacity=".66">
            <path d="M171 17h10v9h-10ZM315 37h11v9h-11ZM192 59h15v9h-15ZM265 58h13v9h-13Z" />
            <path d="M572 134h7v12h-7ZM604 134h8v13h-8ZM649 134h6v12h-6ZM764 129h7v18h-7ZM786 129h9v17h-9ZM915 129h9v14h-9Z" />
          </g>
          {LAMPS.map((x) => (
            <g key={x} transform={`translate(${x} 144)`}>
              <circle r="46" fill={`url(#${id}-light)`} />
              <path d="M-6-4H6L4 6H-4Z" fill="#fff7ce" />
              <ellipse cy="104" rx="44" ry="11" fill={`url(#${id}-light)`} opacity=".75" />
            </g>
          ))}
        </>
      )}
    </g>
  );
}

const RIVER_SKYLINE = "M0 244V174H36V148H74V169H104V132H147V154H179V113H217V191H249V159H284V181H317V146H351V126H393V107H428V153H459V176H486V149H525V169H565V138H595V118H632V100H661V154H693V177H723V146H774V165H806V129H842V151H874V115H912V152H939V181H960V260H0Z";
const RIVER_SHOPS = [[-7, 193, "#b9947c"], [62, 182, "#c6ba9c"], [131, 187, "#a6b3ad"], [200, 204, "#bb9f92"]];
const RIVER_TREES = [[21, 0.58], [253, 0.73], [821, 0.62], [947, 0.81]];

function RiverBridge() {
  return (
    <g>
      {[285, 465, 645, 825].map((x) => (
        <g key={x} transform={`translate(${x} 0)`}>
          <path d="M-10 226H10L15 260H-15Z" fill="var(--side)" />
          <path d="M-10 226H0V260H-15Z" fill="var(--pavement)" opacity=".6" />
        </g>
      ))}
      {[285, 465, 645].map((x) => (
        <g key={x} transform={`translate(${x} 174)`} fill="none" stroke="var(--tree2)">
          <path d="M0 41 27 4 41 0H139L153 4 180 41Z" strokeWidth="5" strokeLinejoin="round" />
          <path d="M26 5v36l28-41v41L90 0v41l36-41v41L154 5v36M0 41 180 41" strokeWidth="2.4" strokeLinejoin="round" />
        </g>
      ))}
      <path d="M259 214H841V226H259Z" fill="var(--roof)" />
      <path d="M259 215H841M259 223H841" stroke="var(--rail)" strokeOpacity=".7" />
    </g>
  );
}

function ChaoPhrayaBackdrop() {
  return (
    <>
      <path d={RIVER_SKYLINE} fill="var(--far)" opacity=".59" />
      <path d="M179 113h38v8h-38zM393 107h35v7h-35zM632 100h29v10h-29zM874 115h38v8h-38z" fill="var(--side)" opacity=".5" />
      <path d="M193 113V96m216 11V91m238 9V79m245 36V97" stroke="var(--far)" strokeWidth="2" opacity=".65" />
      <path d="M0 224 65 210 113 217 182 212 249 225 305 240H756l48-16 91-16 65 13v39H0Z" fill="var(--tree)" opacity=".52" />
      <RiverBridge />

      {RIVER_SHOPS.map(([x, y, color]) => (
        <g key={x} transform={`translate(${x} ${y})`}>
          <rect width="66" height={260 - y} fill={color} />
          <path d="M0 0h66v5H0zM4-5h58v5H4z" fill="var(--rooflight)" />
          <path d="M9 13h10v18H9zM28 13h10v18H28zM47 13h10v18H47z" fill="var(--glass)" />
          <path d="M10 19h8m11 0h8m11 0h8" stroke="var(--window)" strokeWidth="4" />
          <path d="M0 36h66l-5 5H5Z" fill="var(--roof)" />
          <path d="M12 46h16v9H12zM39 46h16v9H39z" fill="var(--window)" />
        </g>
      ))}

      <path d="M841 259v-52h93v52zM880 259v-34h80v34z" fill="var(--facade)" />
      <path d="M819 210 886 186 951 210ZM865 227 924 202 969 227Z" fill="var(--roof)" />
      <path d="M825 208 886 186 946 208M873 223 924 202 965 224" stroke="var(--rooflight)" strokeWidth="2" fill="none" />
      <path d="M852 218h12v18h-12zm21 0h12v18h-12zm19 13h13v28h-13zm21 0h13v28h-13zm21 0h13v28h-13z" fill="var(--glass)" />
      <Trees positions={RIVER_TREES} />
    </>
  );
}

export function WaterwayBackdrop({ river, day, raining }) {
  return <g aria-hidden="true">{river ? <ChaoPhrayaBackdrop /> : <BangBuaBackdrop day={day} raining={raining} />}</g>;
}
