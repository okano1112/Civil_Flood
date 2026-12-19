import { EXIT_GATE, FRONT_GATE, gateSettings, MAX_STREET_MM, ROAD_LINES, SPOTS } from "./campusSurvey.js";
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

function surveyGround() {
  // Zero marks blocked cells. No building floors or pond bottoms in the surface.
  const { inlet, inside: entry, insideMm, crestMm } = FRONT_GATE;
  const ground = new Uint16Array(cols * rows);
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
  for (const [x, y, mm] of SPOTS) {
    const i = indexOf([x, y]);
    if (ground[i]) ground[i] = mm;
  }
  return ground;
}

// Only the narrow entrance profiles depend on the user-calibrated crests.
// Cache the surveyed ground separately from these short ramps.
let survey;
let terrain;
function makeTerrain(gates) {
  survey ??= surveyGround();
  const ground = survey.slice();
  function rampFor(gate, crest) {
    const ramp = new Uint16Array(ground.length);
    const { inlet, inside, insideMm } = gate;
    for (let offset = -8; offset <= 8; offset += CAMPUS.cell) {
      traceRoad(ground, [[inlet[0] + offset, inlet[1], crest],
        [inside[0] + offset, inside[1], insideMm]], ramp);
    }
    for (let i = 0; i < ramp.length; i++) {
      if (ramp[i]) ground[i] = insideMm + Math.round(ramp[i] / 1000 * (crest - insideMm));
    }
    ground[indexOf(inside)] = insideMm;
    return ramp;
  }
  const ramps = gates.map(({ site, crestMm }) => rampFor(site, crestMm));
  return { ground, crests: gates.map(g => g.crestMm),
    sources: gates.map(({ site }, index) => priorityFlood(ground, site, ramps[index])) };
}

// Each source has its own spill elevations. Only its own overtopped ramp
// can be descended immediately. Other ramps remain ordinary terrain.
function priorityFlood(ground, gate, ramp) {
  const order = [];
  const opensAt = new Uint16Array(ground.length);
  const start = indexOf(gate.inlet);
  const base = Math.min(gate.insideMm, ground[start]);
  const queues = [];
  queues[base] = [start];
  opensAt[start] = base;
  for (let level = base; level < queues.length; level++) {
    if (!queues[level]) continue;
    for (const i of queues[level]) {
      order.push(i);
      for (const next of [i - 1, i + 1, i - cols, i + cols]) {
        if (!ground[next] || opensAt[next]) continue;
        // A calibrated gate can also slope uphill towards the campus.
        const barrier = Math.max(level, ramp[next] ? Math.min(ground[next], gate.insideMm) : ground[next]);
        opensAt[next] = barrier;
        (queues[barrier] ??= []).push(next);
      }
    }
  }
  return { ramp, opensAt, order, base };
}

export function parseStreetMm(text) {
  if (typeof text !== "string" || !/^(?:\d+(?:\.\d?)?|\.\d)$/.test(text)) return null;
  const mm = Math.round(Number(text) * 10);
  return mm <= MAX_STREET_MM ? mm : null;
}

// Progress orders the demonstration, not real time. Start all available
// sources at step zero and normalise each filling sequence to the same end.
const END_STEP = 1000;
function waveFor({ ramp, opensAt, order, base }, outsideMm) {
  let count = 0;
  while (count < order.length && opensAt[order[count]] < outsideMm) count++;
  const phase = (k, level) => 70 * Math.log1p(k / 30) + level - base;
  const duration = phase(count, outsideMm);
  const steps = new Uint16Array(count);
  for (let k = 0; k < count; k++) {
    steps[k] = Math.round(END_STEP * phase(k, opensAt[order[k]]) / duration);
  }

  function fill(step, ground, depth) {
    let cells = 0;
    while (cells < count && steps[cells] <= step) cells++;
    const low = opensAt[order[cells - 1]] + 1;
    const high = cells < count ? opensAt[order[cells]] + 1 : outsideMm;
    const a = steps[cells - 1];
    const b = steps[cells] ?? END_STEP;
    const pool = step === END_STEP ? outsideMm : Math.round(low + (high - low) * (step - a) / (b - a));
    for (let k = 0; k < cells; k++) {
      const i = order[k];
      const surface = pool + ramp[i] / 1000 * (outsideMm - pool);
      // All waves share one surface. A junction must never add two depths.
      depth[i] = Math.max(depth[i], Math.round(surface - ground[i]));
    }
  }
  return { steps, order, fill };
}

// Merge sorted arrivals from every open inlet. Count shared cells only once.
function mergeArrivals(waves) {
  if (!waves.length) return { order: [], steps: [] };
  if (waves.length === 1) {
    const [wave] = waves;
    return { order: wave.order.slice(0, wave.steps.length), steps: wave.steps };
  }
  const seen = new Uint8Array(cols * rows);
  const order = [], steps = [];
  const offsets = waves.map(() => 0);
  while (true) {
    let next = -1, earliest = Infinity;
    for (let j = 0; j < waves.length; j++) {
      const step = waves[j].steps[offsets[j]];
      if (step < earliest) { earliest = step; next = j; }
    }
    if (next === -1) break;
    const cell = waves[next].order[offsets[next]++];
    if (seen[cell]) continue;
    seen[cell] = 1;
    order.push(cell);
    steps.push(earliest);
  }
  return { order, steps };
}

// Use a single illustrative exterior water surface referenced to A. Pass the
// calibrated rises and excluded entries along with the two original A/B crests.
export function campusFlood(streetDepthMm, crestMm = FRONT_GATE.crestMm, exitCrestMm = EXIT_GATE.crestMm, options = {}) {
  const valid = mm => Number.isInteger(mm) && mm >= 0 && mm <= MAX_STREET_MM;
  if (!valid(streetDepthMm) || !Number.isInteger(crestMm) || !Number.isInteger(exitCrestMm)) return null;
  const outsideMm = FRONT_GATE.roadMm + streetDepthMm;
  const gates = gateSettings({ ...options, riseMm: crestMm - FRONT_GATE.roadMm, exitRiseMm: exitCrestMm - EXIT_GATE.roadMm })
    .map(gate => ({ ...gate, headMm: outsideMm - gate.crestMm, active: gate.enabled && outsideMm > gate.crestMm }));
  if (!gates.every(gate => valid(gate.riseMm))) return null;
  const headMm = gates[0].headMm;
  const exitHeadMm = gates[1].headMm;
  if (!terrain || gates.some((gate, i) => gate.crestMm !== terrain.crests[i])) terrain = makeTerrain(gates);
  const { ground, sources } = terrain;
  const waves = [];
  gates.forEach((gate, i) => {
    if (gate.active) waves.push(waveFor(sources[i], outsideMm));
  });
  const { order, steps } = mergeArrivals(waves);
  const maxStep = waves.length ? END_STEP : 0;
  function frame(progress = 1) {
    const step = Math.round(Math.min(1, Math.max(0, progress)) * maxStep);
    const depth = new Uint16Array(cols * rows);
    for (const wave of waves) wave.fill(step, ground, depth);
    let cells = 0, sumMm = 0;
    while (cells < steps.length && steps[cells] <= step) sumMm += depth[order[cells++]];
    return {
      cols, rows, order, cells, depth, steps, step, maxStep,
      streetDepthMm, headMm, crestMm, exitHeadMm, exitCrestMm, gates,
      area: cells * CELL_M2, volume: sumMm * CELL_M2 / 1000,
      groundAt: (point) => ground[indexOf(point)],
      depthAt: (point) => depth[indexOf(point)],
    };
  }
  return { headMm, exitHeadMm, gates, frame };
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
