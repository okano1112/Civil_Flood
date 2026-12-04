import "./water-scene-rain.css";

const RAIN_SLANT = 0.19;
const DROPS = Array.from({ length: 34 }, (_, index) => ({
  x: ((index * 17 + 9) % 37 + 0.5) / 37,
  y: ((index * 23 + 14) % 41 + 0.5) / 41,
  phase: ((index * 19 + 5) % 43 + 0.5) / 43,
  length: 12 + (index * 13) % 11,
  duration: 0.65 + ((index * 7) % 9) * 0.075,
  weight: 0.77 + (index % 4) * 0.17,
  opacity: 0.31 + (index % 5) * 0.105,
}));
const SPLASHES = [
  { x: 0.15, y: 16, radius: 13, delay: -0.9, duration: 2.3 },
  { x: 0.32, y: 8, radius: 10, delay: -1.95, duration: 2.7 },
  { x: 0.43, y: 20, radius: 14, delay: -0.3, duration: 2.1 },
  { x: 0.60, y: 12, radius: 12, delay: -1.65, duration: 2.4 },
  { x: 0.72, y: 18, radius: 14, delay: -2.1, duration: 2.8 },
  { x: 0.87, y: 8, radius: 11, delay: -0.45, duration: 2.5 },
];

export function WaterSceneRain({ left, right, top, bottom }) {
  const width = right - left;
  const height = bottom - top;

  return (
    <g className="water-scene-rain" aria-hidden="true" pointerEvents="none">
      {DROPS.map((drop, index) => {
        const x = left + drop.x * width;
        const y = top + drop.y * height;
        const start = top - y - drop.length;
        const end = bottom - y + drop.length;
        return (
          <line
            key={index}
            className="water-scene-rain-drop"
            x1={x}
            y1={y}
            x2={x + drop.length * RAIN_SLANT}
            y2={y + drop.length}
            strokeWidth={drop.weight}
            vectorEffect="non-scaling-stroke"
            style={{
              "--rain-from": `${start * RAIN_SLANT}px, ${start}px`,
              "--rain-to": `${end * RAIN_SLANT}px, ${end}px`,
              "--rain-duration": `${drop.duration}s`,
              "--rain-delay": `${-drop.phase * drop.duration}s`,
              "--rain-opacity": drop.opacity,
            }}
          />
        );
      })}
    </g>
  );
}

export function RainSurfaceRipples({ left, right }) {
  const width = right - left;

  return (
    <g className="water-scene-rain-ripples" aria-hidden="true" pointerEvents="none">
      {SPLASHES.map((splash) => (
        <ellipse
          key={splash.x}
          className="water-scene-rain-ring"
          cx={left + splash.x * width}
          cy={splash.y}
          rx={splash.radius}
          ry={splash.radius * 0.27}
          vectorEffect="non-scaling-stroke"
          style={{
            "--rain-duration": `${splash.duration}s`,
            "--rain-delay": `${splash.delay}s`,
          }}
        />
      ))}
    </g>
  );
}
