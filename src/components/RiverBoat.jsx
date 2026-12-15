import { useId } from "react";

// The bow faces right. The parent places y=0 on the moving river surface.
export function RiverBoat({ day, raining }) {
  const id = useId();
  const cream = day ? (raining ? "#ddd9c9" : "#fff3cf") : "#a5b8c0";
  const trim = day ? (raining ? "#cf4b24" : "#f8551d") : "#a52f1e";
  const glint = day ? "#ffbb68" : "#ffc35f";
  const foam = day ? "#d1fcf6" : "#87cddd";
  const glass = day ? (raining ? "#617c89" : "#6da7b9") : "#ffcd74";

  return (
    <g aria-hidden="true" pointerEvents="none" strokeLinejoin="round" strokeLinecap="round">
      <defs>
        <linearGradient id={id + "-teak"} x2="0" y2="1">
          <stop stopColor={day ? "#ffe199" : "#c47537"} />
          <stop offset=".42" stopColor={day ? "#c66227" : "#873d27"} />
          <stop offset=".78" stopColor={day ? "#83371e" : "#49201f"} />
          <stop offset="1" stopColor="#291d20" />
        </linearGradient>
        <linearGradient id={id + "-glass"} x2="0" y2="1">
          <stop stopColor={day ? "#142b35" : "#dd8742"} />
          <stop offset=".25" stopColor={glass} />
          <stop offset="1" stopColor={day ? "#113948" : "#74452e"} />
        </linearGradient>
        <radialGradient id={id + "-lamp"}>
          <stop stopColor="#fffbc5" />
          <stop offset=".25" stopColor="#ffd474" stopOpacity=".6" />
          <stop offset="1" stopColor="#ffb549" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* Broken reflections leave the moving surface visible between strokes. */}
      <ellipse cx="127" cy="2" rx="126" ry="5" fill="#0a2333" opacity=".48" />
      <g fill="none" opacity={raining ? ".27" : ".46"}>
        <path d="M16 5h75m7 0h117m10-1h18M52 9h69m13 0h51m13-1h23M29 12h39m58 1h32" stroke="#2b2224" strokeWidth="3" />
        <path d="M34 8h51m13 1h22m21-2h62m8 0h22M70 12h30m72 0h50M44 24h23m7-1h37m34 2h54M87 28h36m31 0h16" stroke={trim} strokeWidth="2" />
        <path d="M45 16h16m8 2h6m18-3h19m11 3h29m26-2h9m7 2h22M30 20h11m39 1h13m71-2h15m37-5h13M56 31h21m43 1h17m55-1h13" stroke={day ? cream : glint} strokeWidth="1.8" />
      </g>

      {/* Thai ensign at the stern and the orange service flag above the wheelhouse. */}
      <path d="M13-15 10-45M203-36 201-58" stroke={cream} strokeWidth="1.6" />
      <path d="M10-45Q6-47 1-45T-9-45L-8-33Q-3-31 2-33T11-33Z" fill="#c72b38" />
      <path d="M10-39Q6-41 1-39T-8-39" fill="none" stroke="#faf5de" strokeWidth="8" strokeLinecap="butt" />
      <path d="M10-39Q6-41 1-39T-8-39" fill="none" stroke="#233864" strokeWidth="4" strokeLinecap="butt" />
      <path d="M201-57Q196-59 190-56T177-57L178-44Q185-41 191-44T202-44Z" fill="#ff780b" stroke="#ba4916" strokeWidth=".7" />
      <path d="M200-55Q196-57 191-54T179-55" fill="none" stroke="#ffb14b" />

      <path d="M5-13v-12h38m-38 6h36M18-24v11M30-24v11M220-21l32-7v9m-16-5v7" stroke={cream} fill="none" strokeWidth="1.6" />
      <path d="M34-12v-21H207L222-18H233v6Z" fill={cream} />
      <path d="M39-32H206L218-18H192v4H39Z" fill={`url(#${id}-glass)`} />
      {Array.from({ length: 10 }, (_, index) => (
        <g key={index} transform={`translate(${39 + index * 15} -32)`}>
          <path d="M0 1h2v17H0Z" fill={cream} />
          <path d="M4 3h5L3 12V8Z" fill="#fffae2" opacity={day ? ".24" : ".42"} />
          <path d="M5 18v-3q0-4 4-4t4 4v3Z" fill="#162e38" />
          <circle cx="9" cy="10" r="2.4" fill="#25313a" />
        </g>
      ))}
      <path d="M189-32v18M203-31l8 13" stroke={cream} strokeWidth="2.4" />
      <path d="M30-31 37-38H202L217-32 208-30H31Z" fill={cream} stroke="#653526" />
      <path d="M30-33H215L218-30H28Z" fill={trim} />
      <path d="M40-37H201" stroke={day ? "#fffef8" : "#dee3d8"} strokeWidth="1.6" />
      <path d="M36-17H190V-12H36Z" fill={trim} />
      <path d="M35-17H189" stroke={cream} />
      <circle cx="26" cy="-22" r="5" fill="none" stroke={trim} strokeWidth="3.4" />
      <circle cx="26" cy="-22" r="5" fill="none" stroke="#fff9df" strokeDasharray="2.5 5.35" strokeWidth="3.4" />

      <path d="M1-15Q170-10 238-18L269-26Q260-9 235-2Q207 2 20 0L5-5Z" fill={`url(#${id}-teak)`} stroke="#372527" strokeWidth="1.5" />
      <path d="M2-15Q170-10 238-18L269-26" fill="none" stroke={cream} strokeWidth="2.5" />
      <path d="M6-10Q158-5 231-12L261-20M16-5Q161 0 225-8" stroke={glint} fill="none" strokeOpacity=".8" />
      <path d="M245-19 250-11 263-20 266-25Z" fill={trim} />
      <path d="M255-22q1 8 7 11m-4-12q2 6 9 8" fill="none" stroke="#ffcb36" strokeWidth="2" />
      {[15, 53, 102, 151, 196, 226].map((x, i) => (
        <g key={x} transform={`translate(${x} ${i > 3 ? -11 : -9})`}>
          <circle r="4.5" fill="#1e242a" />
          <circle r="2.2" fill="#52372e" stroke="#090f17" />
          <path d="M-3-2Q-1-5 2-3" stroke="#8f9292" fill="none" strokeWidth=".8" />
        </g>
      ))}
      {!day && (
        <g>
          {[28, 216, 263].map((x, i) => (
            <g key={x} transform={`translate(${x} ${i === 2 ? -24 : -30})`}>
              <circle r="13" fill={`url(#${id}-lamp)`} />
              <circle r="1.7" fill="#fff8cc" />
            </g>
          ))}
          <path d="M16 8h21m-14 4h8m-11 7h9m175-8h17m-12 4h20m-18 9h7m28-16h15m-13 6h9m-8 7h5" stroke={glint} strokeWidth="1.8" opacity=".75" />
        </g>
      )}
      <path d="M-11-2Q-3-7 2-3L0-7Q8-1 17-2L14 0Q30-1 42 3H-3L5 1ZM192 2Q232 0 246-8L243-5Q250-9 259-8L252-5Q269-6 277-1L264-2L267 0Q251-2 240 2Z" fill={foam} opacity=".86" />
      <path d="M-10 6h24m6-2h11m6-1h41m72-1h33m47 3h14m6-2h15m9-2h7" fill="none" stroke={foam} strokeWidth="1.6" opacity=".72" />
    </g>
  );
}
