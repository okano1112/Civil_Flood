import { useId } from "react";
import "./canal-road.css";

function Roadside() {
  return (
    <g>
      <path d="M0 65h42V55h33v19h36V64h23v16h47V57h28v24h141V69h33V52h29v16h24v11h58V62h16v13h80V54h46v18h164v40H0Z" fill="#c9e1e9" />
      <path d="M0 78q28-29 49-3q30-17 47 5q40-21 68-2q35-13 59 6v24H0ZM320 91q15-30 54-15q16-17 37-4q35-17 56 14q50-21 76 1q36-22 74-3q49-22 103-2h80v27H320Z" fill="#a0cbb3" />
      <path d="M667 103V59h41V38h62v20h30v45" fill="#fbfaf6" stroke="#aec6d2" strokeWidth="2" />
      <path d="M675 70h30m-30 13h30m-30 13h30m9-36h53m-53 13h53m-53 13h53m9-16h24m-24 13h24" stroke="#7297ac" strokeWidth="8" strokeDasharray="9 5" />
      <path d="M704 30h70v20h-70Z" fill="#9f1646" />
      <text x="739" y="45" textAnchor="middle" fill="white" fontSize="15" fontWeight="800">SPU</text>
      {[[426, 1], [638, 1.15], [793, 0.9]].map(([x, size]) => (
        <g key={x} transform={`translate(${x} 104) scale(${size})`}>
          <path d="M0 0v-32" stroke="#716352" strokeWidth="4" />
          <path d="M0-13c-28 0-25-22-16-25c2-22 31-25 33 0c13 12 3 25-17 25" fill="#55997c" />
          <circle cx="-5" cy="-39" r="13" fill="#78b68a" />
        </g>
      ))}
      <path d="M365 104V68q0-7 7-7h21" fill="none" stroke="#536779" strokeWidth="3" />
      <path d="M383 62h14" stroke="#536779" strokeWidth="7" strokeLinecap="round" />
      <path d="M335 101h465v23H335Z" fill="#667480" />
      <path d="M335 104h465" stroke="#f6f2e9" strokeWidth="6" />
      <path d="M335 104h465" stroke="#35404c" strokeWidth="6" strokeDasharray="22 22" />
      <path d="M335 118h465" stroke="#f9f6db" strokeWidth="2" strokeDasharray="34 23" />
      <g transform="translate(497 76)">
        <ellipse cx="49" cy="36" rx="54" ry="3" fill="#3f505a" />
        <path d="M0 29V14l15-1L27 2Q29 0 35 0H55Q60 0 74 13l20 4q6 1 6 9v4H0Z" fill="#aa2634" />
        <path d="M21 13l11-10h8v10ZM44 13V3h12l13 10Z" fill="#dfedf2" />
        <path d="M3 17h5m83 4h7" stroke="#ffdd89" strokeWidth="4" />
        {[19, 79].map((x) => <circle key={x} cx={x} cy="29" r="5.5" fill="#e1e9ef" stroke="#283441" strokeWidth="5" />)}
      </g>
    </g>
  );
}

export function CanalRoadSection({ waterCm, bankCm, streetDepthMm, roadProgress, paused }) {
  const id = useId();
  const head = waterCm - bankCm;
  const spilling = head > 0;
  const canal = (waterCm / 100).toFixed(2);
  const bank = (bankCm / 100).toFixed(2);
  const road = (streetDepthMm / 10).toFixed(1);
  // Independent diagram scales. Exaggerate shallow water to make the first few mm visible.
  const surface = 88 - Math.sign(head) * Math.min(30, Math.sqrt(Math.abs(head)) * 4.5);
  const shoreline = 233 - Math.max(0, surface - 88) * 25 / 62;
  const pool = 123 - 1.32 * Math.sqrt(streetDepthMm);
  const front = 386 + 440 * roadProgress;
  const cascade = `M205 ${surface}H287C337 ${surface} 335 ${pool} 377 ${pool}`;
  const status = spilling ? "ล้นตลิ่ง" : head === 0 ? "เสมอตลิ่ง" : "ต่ำกว่าตลิ่ง";

  return (
    <div className="canal-road" data-paused={paused} role="img"
      aria-label={`ภาพสมมติ คลองบางบัว ${canal} ม.รทก. ${status} ระดับตลิ่ง ${bank} ม.รทก. น้ำบนถนนพหลโยธินลึก ${road} ซม. วัดจากพื้นถนน`}>
      <svg viewBox="0 0 800 150" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <linearGradient id={id} x2="0" y2="1">
            <stop stopColor="#44d4e9" />
            <stop offset="1" stopColor="#067db4" />
          </linearGradient>
        </defs>
        <Roadside />
        <path d="M208 150l25-62h68c26 0 25 35 56 35h443v27Z" fill="#254252" />
        <path d="M210 150l25-61h67c24 0 24 33 55 33h-97l-9 28Z" fill="#b29a75" />
        <path d="M208 150l25-62h68c26 0 25 35 56 35" stroke="#6c7e67" strokeWidth="7" fill="none" />
        <path d="M232 88h70" stroke="#b1d477" strokeWidth="5" />
        <path d={`M0 ${surface}H${shoreline}L208 150H0Z`} fill={`url(#${id})`} />
        <path d={`M0 ${surface}H${spilling ? 205 : shoreline}`} stroke="#08699a" strokeWidth="2.5" />
        <path d={`M13 ${surface + 6}h30m6 0h12m25 8h33m16-6h19m9 0h26`} stroke="#b4f6ff" strokeWidth="2" strokeLinecap="round" />
        {streetDepthMm > 0 && (
          <g>
            <path d={`M302 ${pool}H${front - 28}Q${front} ${pool} ${front} 124H355Q329 124 302 ${pool}Z`}
              fill={`url(#${id})`} opacity=".82" />
            <path d={`M357 ${pool}H${front - 28}Q${front} ${pool} ${front} 123`} stroke="#0476a8" strokeWidth="2" fill="none" />
            <path className="canal-road-current" d={`M363 ${pool + 1}H${front - 25}`} stroke="#cfedff" strokeWidth="2" strokeDasharray="24 16" />
          </g>
        )}
        {spilling && (
          <g>
            <path d={`${cascade}L385 124H357C326 124 327 88 301 88H233V${surface}Z`} fill={`url(#${id})`} />
            <path d={cascade} stroke="#077bb0" strokeWidth="3" fill="none" />
            <path className="canal-road-current" d={cascade} stroke="white" strokeWidth="2" fill="none" strokeDasharray="24 16" />
            <path d="M247 71h41l-8-6m8 6-8 6" fill="none" stroke="#063c57" strokeWidth="3.5" strokeLinecap="round" />
            <g transform={`translate(366 ${pool})`} fill="#e7fbff">
              <path d="M-15 0Q-18-9-10-5Q-6-17 0-4Q9-10 11 0Z" />
              <circle cx="7" cy="-12" r="2.5" /><circle cx="17" cy="-7" r="2" />
            </g>
          </g>
        )}
        <path d="M161 88H312" stroke="#7b4b14" strokeWidth="2.5" strokeDasharray="7 5" />
        <circle cx="268" cy="88" r="4.5" stroke="#744916" strokeWidth="2" fill="#ffdf88" />
      </svg>
      <div className="canal-road-readings" aria-hidden="true">
        <span>คลองบางบัว<b>{canal} ม.รทก.</b></span>
        <span>ตลิ่ง<b>{bank} ม.รทก.</b></span>
        <span>ถนนพหลโยธิน<b>{streetDepthMm > 0 ? `ลึก ${road} ซม.` : "ถนนแห้ง"}</b></span>
      </div>
      <span className="canal-road-note" aria-hidden="true">ภาพสมมติ · ระดับคลองและถนนใช้คนละฐาน</span>
    </div>
  );
}
