import { useId } from "react";
import { BANG_BUA_ART } from "@/config";
import riverDay from "@/assets/chao-phraya-day.jpg";
import riverNight from "@/assets/chao-phraya-night.jpg";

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

export function ChaoPhrayaPanorama({ night, ...viewport }) {
  return <image href={night ? riverNight : riverDay} {...viewport} />;
}

export function WaterwayBackdrop({ river, day, raining }) {
  return (
    <g aria-hidden="true">
      {river
        ? <ChaoPhrayaPanorama x="0" y="-60" width="960" height="320" night={!day} />
        : <BangBuaBackdrop day={day} raining={raining} />}
    </g>
  );
}
