const CANAL_BUILDING_TOPS = [185, 147, 178, 120, 150, 168, 128, 179, 141, 172, 116, 177, 157, 140, 170, 186, 140, 155, 183, 148];
const CANAL_HOMES = [
  [514, 185, "#b9a992"], [600, 192, "#a6b9b6"], [686, 185, "#d0ba9e"],
  [772, 192, "#a5b8ac"], [858, 185, "#c2b3a5"],
];
const CANAL_TREES = [
  [24, 1.4], [63, 0.9], [306, 1.25], [465, 1.3], [495, 0.7], [594, 0.45], [764, 0.5], [946, 1.15],
];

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

function BangBuaBackdrop() {
  return (
    <>
      <g fill="var(--far)" opacity=".7">
        {CANAL_BUILDING_TOPS.map((top, index) => (
          <rect key={index} x={index * 48} y={top} width="42" height={260 - top} rx="1" />
        ))}
      </g>

      <path d="M72 55L91 43H283L296 55Z" fill="var(--rooflight)" />
      <rect x="72" y="55" width="222" height="158" fill="var(--facade)" />
      <path d="M294 55L315 67V216L294 224Z" fill="var(--side)" />
      {Array.from({ length: 14 }, (_, floor) => (
        <g key={floor} transform={`translate(0 ${64 + floor * 10})`}>
          <rect x="82" width="200" height="5" rx="1" fill="var(--glass)" />
          <path d="M103 0v5m37 -5v5m37 -5v5m37 -5v5m37 -5v5" stroke="var(--facade)" strokeWidth="1.5" />
        </g>
      ))}
      <rect x="72" y="55" width="222" height="7" fill="var(--rooflight)" />
      <rect x="71" y="210" width="224" height="47" fill="#a66a60" />
      <path d="M87 215h51v42H87zM153 218h60v39h-60zM228 215h50v42h-50z" fill="var(--glass)" />
      <rect x="146" y="210" width="73" height="7" rx="2" fill="#ed4c91" />

      {/* ป้าย SPU บนด้านหน้าอาคาร */}
      <rect x="118" y="66" width="130" height="85" rx="4" fill="#fff" stroke="#ecdae2" />
      <image href="/spu-logo.png" x="128" y="75" width="110" height="66" />

      <rect x="320" y="144" width="138" height="114" fill="var(--side)" />
      <rect x="326" y="149" width="126" height="77" fill="var(--glass)" />
      {Array.from({ length: 40 }, (_, index) => (
        <rect
          key={index}
          x={330 + 15 * (index % 8)}
          y={153 + 15 * Math.floor(index / 8)}
          width="9"
          height="7"
          rx="1"
          fill="var(--window)"
          opacity=".74"
        />
      ))}
      <rect x="326" y="229" width="126" height="29" fill="var(--facade)" />

      {CANAL_HOMES.map(([x, y, color]) => (
        <g key={x} transform={`translate(${x} ${y})`}>
          <rect width="80" height={260 - y} fill={color} />
          <path d="M-5 0L40 -21L85 0Z" fill="var(--roof)" />
          <path d="M11 9h21v18H11zM48 9h21v18H48z" fill="var(--window)" />
          <path d="M12 42h19v20H12zM46 40h22v28H46z" fill="var(--glass)" />
          <path d="M3 32H77M7 27V34M22 27V34M37 27V34M52 27V34M67 27V34" stroke="#e6ded1" strokeWidth="1.5" />
          <path d="M0 34H80" stroke="#f1e5d1" strokeWidth="3" />
        </g>
      ))}
      <Trees positions={CANAL_TREES} />
    </>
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

export function WaterwayBackdrop({ river }) {
  return <g aria-hidden="true">{river ? <ChaoPhrayaBackdrop /> : <BangBuaBackdrop />}</g>;
}
