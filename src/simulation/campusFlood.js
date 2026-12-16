import { FRONT_GATE, MAX_STREET_MM, ROAD_LINES, SPOTS } from "./campusSurvey.js";
import { ANNEXES, FOOTPRINTS, METRES_PER_PIXEL, PERIMETER, POND } from "./campusPlan.js";

// The 1950-pixel-wide A3 sheet is padded one row to a whole number of cells.
export const CAMPUS = { width: 1950, height: 1380, cell: 4, inlet: FRONT_GATE.inlet };
export const CELL_M2 = (CAMPUS.cell * METRES_PER_PIXEL) ** 2;
const cols = Math.ceil(CAMPUS.width / CAMPUS.cell);
const rows = Math.ceil(CAMPUS.height / CAMPUS.cell);
const indexOf = ([x, y]) => Math.floor(y / CAMPUS.cell) * cols + Math.floor(x / CAMPUS.cell);

// Ground positions under roof labels and neighbouring outdoor survey spots.
export const CAMPUS_POINTS = [
  { id: 1, roof: [875, 630], point: [1021, 705] },
  { id: 2, roof: [1103, 878], point: FRONT_GATE.inside },
  { id: 3, roof: [1780, 790], point: [1730, 760] },
  { id: 4, roof: [1689, 767], point: [1638, 795] },
  { id: 5, roof: [1490, 529], point: [1295, 645] },
  { id: 6, roof: [1717, 205], point: [1722, 318] },
  { id: 7, roof: [1730, 532], point: [1635, 566] },
  { id: 8, roof: [1130, 210], point: [1157, 332] },
  { id: 9, roof: [1486, 294], point: [1449, 394] },
  { id: 10, roof: [1245, 209], point: [1206, 332] },
  { id: 11, roof: [616, 383], point: [591, 501] },
  // Use the surveyed junction at the end of the rear lane. The spot directly
  // behind the media centre projects onto its roof in the elevation view.
  { id: 12, roof: [1484, 172], point: [1349, 126] },
];

// Reject distant polygons before testing their edges against each 4 px cell.
function makeMask(polygon) {
  const xs = polygon.map(([x]) => x);
  const ys = polygon.map(([, y]) => y);
  const minX = Math.min(...xs), maxX = Math.max(...xs);
  const minY = Math.min(...ys), maxY = Math.max(...ys);
  return (x, y) => {
    if (x < minX || x > maxX || y < minY || y > maxY) return false;
    let contained = false;
    for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
      const [ax, ay] = polygon[i];
      const [bx, by] = polygon[j];
      if ((ay > y) !== (by > y) && x < ax + (bx - ax) * (y - ay) / (by - ay)) contained = !contained;
    }
    return contained;
  };
}

const inCampus = makeMask(PERIMETER);
const obstacles = [...Object.values(FOOTPRINTS), ...Object.values(ANNEXES), POND].map(makeMask);

// Interpolate only ground points. Reuse the four nearest spot slots throughout
// the raster pass to avoid allocating a candidate list per outdoor cell.
function estimateMm(x, y, distances, levels) {
  distances.fill(Infinity);
  for (const spot of SPOTS) {
    const d2 = (x - spot[0]) ** 2 + (y - spot[1]) ** 2;
    if (!d2) return spot[2];
    if (d2 >= distances[3]) continue;
    let pos = 3;
    while (pos > 0 && d2 < distances[pos - 1]) {
      distances[pos] = distances[pos - 1];
      levels[pos] = levels[pos - 1];
      pos--;
    }
    distances[pos] = d2;
    levels[pos] = spot[2];
  }
  let sum = 0, weight = 0;
  for (let i = 0; i < distances.length; i++) {
    sum += levels[i] / distances[i];
    weight += 1 / distances[i];
  }
  return Math.round(sum / weight);
}

// Preserve the measured road gradients through the spaces between spot levels.
// A narrow approach descends from the gate to the first inside road reading.
function traceRoad(ground, chain, ramp) {
  for (let n = 1; n < chain.length; n++) {
    const [x, y, z] = chain[n - 1];
    const [endX, endY, endZ] = chain[n];
    const length = Math.ceil(Math.hypot(endX - x, endY - y));
    for (let k = 0; k <= length; k++) {
      const t = k / length;
      const i = indexOf([x + t * (endX - x), y + t * (endY - y)]);
      if (!ground[i]) continue;
      ground[i] = Math.round(z + t * (endZ - z));
      if (ramp) {
        // Use endpoint rows, since the crest symbol lies on a grid boundary.
        const entryRow = Math.floor(endY / CAMPUS.cell);
        const crestRow = Math.floor(y / CAMPUS.cell);
        ramp[i] = Math.round((Math.floor(i / cols) - entryRow) / (crestRow - entryRow) * 1000);
      }
    }
  }
}

function makeTerrain() {
  // Zero marks blocked cells. No building floors or pond bottoms in the surface.
  const { inlet, inside: entry, insideMm, crestMm } = FRONT_GATE;
  const ground = new Uint16Array(cols * rows);
  const ramp = new Uint16Array(ground.length);
  const distances = new Float64Array(4);
  const levels = new Uint16Array(4);
  for (let i = 0; i < ground.length; i++) {
    const x = (i % cols + 0.5) * CAMPUS.cell;
    const y = (Math.floor(i / cols) + 0.5) * CAMPUS.cell;
    if (!inCampus(x, y) || obstacles.some((blocked) => blocked(x, y))) continue;
    ground[i] = estimateMm(x, y, distances, levels);
    // Grade the frontage up to the gate. Otherwise the low pond-road spots
    // extrapolate through the shoulder and pool alongside the crest first.
    if (y > entry[1] && x > 1240 && x < 1385) {
      const t = Math.min(1, (y - entry[1]) / (inlet[1] - entry[1]));
      ground[i] = Math.max(ground[i], Math.round(insideMm + t * (crestMm - insideMm)));
    }
  }
  for (const line of ROAD_LINES) traceRoad(ground, line);
  for (let offset = -8; offset <= 8; offset += 4) {
    traceRoad(ground, [[inlet[0] + offset, inlet[1], crestMm],
      [entry[0] + offset, entry[1], insideMm]], ramp);
  }
  for (const [x, y, mm] of SPOTS) {
    const i = indexOf([x, y]);
    if (ground[i]) ground[i] = mm;
  }

  // Bucketed priority flood. Each cell opens at the lowest possible maximum
  // ground elevation along any connected path from the gate. Within the same
  // elevation bucket, walk the front outwards in FIFO order.
  const order = [];
  const opensAt = new Uint16Array(ground.length);
  const start = indexOf(inlet);
  const queues = [];
  queues[insideMm] = [start];
  opensAt[start] = insideMm;
  for (let level = insideMm; level < queues.length; level++) {
    if (!queues[level]) continue;
    for (const i of queues[level]) {
      order.push(i);
      for (const next of [i - 1, i + 1, i - cols, i + cols]) {
        if (!ground[next] || opensAt[next]) continue;
        // Once the exterior crest is overtopped the ramp is a downhill inlet.
        const barrier = Math.max(level, ramp[next] ? insideMm : ground[next]);
        opensAt[next] = barrier;
        (queues[barrier] ??= []).push(next);
      }
    }
  }
  return { ground, ramp, opensAt, order };
}

let terrain;
export function parseStreetMm(text) {
  if (typeof text !== "string" || !/^(?:\d+(?:\.\d?)?|\.\d)$/.test(text)) return null;
  const mm = Math.round(Number(text) * 10);
  return mm <= MAX_STREET_MM ? mm : null;
}

// Depth is measured above Phahonyothin Road, never a canal reading or MSL.
// Progress is presentation order, not hydraulic time. At 1 the connected
// surface has equilibrated with a continuously maintained outside water level.
export function campusFlood(streetDepthMm, crestMm = FRONT_GATE.crestMm) {
  if (!Number.isInteger(streetDepthMm) || streetDepthMm < 0 || streetDepthMm > MAX_STREET_MM ||
      !Number.isInteger(crestMm) || crestMm < FRONT_GATE.roadMm || crestMm > FRONT_GATE.roadMm + MAX_STREET_MM) return null;
  const outsideMm = FRONT_GATE.roadMm + streetDepthMm;
  const headMm = outsideMm - crestMm;
  let count = 0;
  if (headMm > 0) {
    terrain ??= makeTerrain();
    while (count < terrain.order.length && terrain.opensAt[terrain.order[count]] < outsideMm) count++;
  }
  const order = count ? terrain.order.slice(0, count) : [];
  const steps = new Uint16Array(count);
  const { insideMm } = FRONT_GATE;
  // Give the first metres at the gate visible screen time even on large floods.
  const stepAt = (k, mm) => Math.round(70 * Math.log1p(k / 30) + mm - insideMm);
  const maxStep = count ? stepAt(count, outsideMm) : 0;
  for (let k = 0; k < count; k++) steps[k] = stepAt(k, terrain.opensAt[order[k]]);

  function frame(progress = 1) {
    const step = Math.round(Math.min(1, Math.max(0, progress)) * maxStep);
    let cells = 0;
    while (cells < count && steps[cells] <= step) cells++;
    // Interpolate the pool level between consecutive spill thresholds.
    const low = cells ? terrain.opensAt[order[cells - 1]] + 1 : insideMm;
    const high = cells < count ? terrain.opensAt[order[cells]] + 1 : outsideMm;
    const a = steps[cells - 1] ?? 0;
    const b = steps[cells] ?? maxStep;
    const pool = step === maxStep ? outsideMm : Math.round(low + (high - low) * (step - a) / (b - a));
    const depth = new Uint16Array(cols * rows);
    let sumMm = 0;
    for (let k = 0; k < cells; k++) {
      const i = order[k];
      const slope = terrain.ramp[i] / 1000;
      const ground = slope ? insideMm + slope * (crestMm - insideMm) : terrain.ground[i];
      const surface = pool + slope * (outsideMm - pool);
      depth[i] = Math.round(surface - ground);
      sumMm += depth[i];
    }
    return {
      cols, rows, order, cells, depth, steps, step, maxStep, streetDepthMm, headMm, crestMm,
      area: cells * CELL_M2, volume: sumMm * CELL_M2 / 1000,
      groundAt: (point) => {
        const i = indexOf(point);
        const map = terrain ??= makeTerrain();
        return map.ramp[i] ? insideMm + Math.round(map.ramp[i] / 1000 * (crestMm - insideMm)) : map.ground[i];
      },
      depthAt: (point) => depth[indexOf(point)],
    };
  }
  return { headMm, frame };
}

// Public station data describes the canal only. Never infer the gate water level from it.
export function stationLevels(station) {
  if (station?.dataStatus !== "fresh" || station.online === false || station.unit !== "m"
    || station.verticalDatum !== "MSL" || !Number.isFinite(station.bank) || !Number.isFinite(station.waterLevel)) return null;
  const waterCm = Math.round(station.waterLevel * 100);
  const bankCm = Math.round(station.bank * 100);
  return { waterCm, bankCm, stageCm: waterCm - bankCm };
}

// MSL input for the presentation. The older CSV/API uses a separate, narrower relative range.
export const DEMO_BANK_CM = 80;
export const LEVEL_RANGE = { min: -2, max: 3 };
export function parseLevelCm(value) {
  if (typeof value !== "string" || !/^-?(?:\d+\.?\d{0,2}|\.\d{1,2})$/.test(value)) return null;
  const level = Number(value);
  return level >= LEVEL_RANGE.min && level <= LEVEL_RANGE.max ? Math.round(level * 100) : null;
}
