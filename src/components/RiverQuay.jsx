import { useId } from "react";

// The surface covers the quay ladder and fenders as the river rises.
export function RiverQuay({ y, height, day }) {
  const id = useId();
  return (
    <g className="river-quay" transform={`translate(0 ${y})`} aria-hidden="true">
      <defs>
        <linearGradient id={id + "-stone"} x2="0" y2="1">
          <stop stopColor={day ? "#877b69" : "#463c42"} />
          <stop offset=".06" stopColor={day ? "#d3bea1" : "#64524b"} />
          <stop offset=".45" stopColor={day ? "#948e79" : "#253347"} />
          <stop offset="1" stopColor="#182e37" />
        </linearGradient>
        <pattern id={id + "-blocks"} width="144" height="48" patternUnits="userSpaceOnUse">
          <path d="M0 0H144V24H0ZM36 24V48M72 0V24M108 24V48M0 48H144" stroke="#292723" strokeOpacity=".42" strokeWidth="2" fill="none" />
          <path d="M0 2H144M0 26H144M2 0V24M74 0V24M38 24V48M110 24V48" stroke="#fff3c6" strokeOpacity=".35" fill="none" />
          <path d="M0 2H72V23H0ZM108 26H144V47H108Z" fill="#41372b" opacity=".12" />
          <path d="M38 26H107V47H38Z" fill="#ffebba" opacity=".09" />
        </pattern>
        <filter id={id + "-grain"} colorInterpolationFilters="sRGB">
          <feTurbulence baseFrequency=".38" numOctaves="2" type="fractalNoise" />
          <feColorMatrix type="saturate" values="0" />
        </filter>
        <radialGradient id={id + "-light"}>
          <stop stopColor="#ffc16c" stopOpacity=".63" />
          <stop offset="1" stopColor="#ee8c44" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="960" height={height} fill={`url(#${id}-stone)`} />
      <rect width="960" height={height} fill={`url(#${id}-blocks)`} />
      <rect width="960" height={height} filter={`url(#${id}-grain)`} opacity=".28" />
      <path d="M0 5H960" stroke="#281a11" strokeWidth="7" opacity=".35" />
      {!day && [96, 457, 936].map((x) => (
        <ellipse key={x} cx={x} rx="102" ry="83" fill={`url(#${id}-light)`} />
      ))}
      <g opacity={day ? 1 : .8}>
        {[66, 316, 611, 824].map((x) => (
          <g key={x} transform={`translate(${x} 0) scale(.79)`}>
            <path d="M-9 5 -3 40H5L9 5" stroke="#453a30" strokeWidth="3.5" fill="none" />
            <path d="M-9 5 -3 40H5L9 5" stroke="#bb9a69" strokeWidth="1.4" strokeDasharray="2 1" fill="none" />
            <g fill="none" strokeWidth="12">
              <circle cx="4" cy="63" r="22" stroke="#102731" opacity=".35" />
              <circle cy="59" r="22" stroke="#202b31" />
              <circle cy="59" r="23" stroke="#485057" strokeWidth="1.6" />
              <path d="M-23 51a24 24 0 0 1 46 0" stroke="#859099" strokeWidth="1.6" />
            </g>
          </g>
        ))}
        <g transform="translate(480 0)" fill="none" strokeLinecap="round">
          <path d="M4 3V213M38 3V213" stroke="#141d25" opacity=".32" strokeWidth="8" />
          <path d="M0 11H34M0 28H34M0 45H34M0 62H34M0 79H34M0 96H34M0 113H34M0 130H34" stroke="#29383b" strokeWidth="5" />
          <path d="M0 10H34M0 27H34M0 44H34M0 61H34M0 78H34M0 95H34M0 112H34M0 129H34" stroke="#aeb9b0" strokeWidth="2" />
          <path d="M0 0V210M34 0V210" stroke="#35484b" strokeWidth="7" />
          <path d="M-1 0V210M33 0V210" stroke="#b4c2b9" strokeWidth="2.5" />
        </g>
      </g>
    </g>
  );
}
