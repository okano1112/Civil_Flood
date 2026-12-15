import { FRONT_GATE, MAX_STREET_MM, ROAD_LINES, SPOTS } from "./campusSurvey.js";

// Approximate scale on the illustration. See docs/CAMPUS_FLOOD.md for the street baseline.
export const CAMPUS = { width: 1639, height: 960, cell: 4, inlet: FRONT_GATE.inlet };
export const CELL_M2 = (CAMPUS.cell * 0.24) ** 2;
const cols = Math.ceil(CAMPUS.width / CAMPUS.cell);
const rows = Math.ceil(CAMPUS.height / CAMPUS.cell);
const indexOf = ([x, y]) => Math.floor(y / CAMPUS.cell) * cols + Math.floor(x / CAMPUS.cell);

// Roof labels and nearby outdoor sampling points. The top-down reference has no 8 or 12.
export const CAMPUS_POINTS = [
  { id: 1, roof: [748, 719], point: [817, 650] },
  { id: 2, roof: [990, 810], point: FRONT_GATE.inside },
  { id: 3, roof: [1495, 520], point: [1506, 595] },
  { id: 4, roof: [1407, 539], point: [1395, 618] },
  { id: 5, roof: [1175, 442], point: [1102, 553] },
  { id: 6, roof: [1263, 142], point: [1262, 268] },
  { id: 7, roof: [1380, 342], point: [1323, 431] },
  { id: 9, roof: [1093, 260], point: [1020, 393] },
  { id: 10, roof: [873, 334], point: [838, 464] },
  { id: 11, roof: [442, 655], point: [697, 558] },
];

const perimeter = [
  [580,390],[1296,36],[1550,555],[1580,628],[1623,842],[80,842],[104,740],[647,486],
];
const obstacles = [
  // Roofs and the pond are impermeable in this demonstration.
  [[642,759],[643,735],[655,735],[652,705],[690,671],[687,659],[716,638],[735,638],[737,630],[788,633],[784,645],[816,666],[806,678],[842,705],[839,732],[849,733],[848,765],[833,766],[797,811],[770,810],[770,838],[720,838],[720,812],[690,814],[655,770]],
  [[850,788],[1128,789],[1128,836],[850,834]],
  [[1436,470],[1495,447],[1549,565],[1492,591]],
  [[1352,498],[1413,473],[1467,583],[1405,615]],
  [[1038,411],[1230,322],[1238,337],[1243,334],[1320,486],[1302,494],[1303,503],[1235,532],[1229,514],[1200,528],[1203,547],[1130,586]],
  [[1165,130],[1186,119],[1178,108],[1296,54],[1356,168],[1294,199],[1300,219],[1247,250],[1240,236],[1224,244]],
  [[1284,283],[1390,234],[1482,420],[1371,471]],
  [[954,228],[1144,138],[1232,303],[1045,398]],
  [[749,337],[770,326],[759,315],[901,245],[906,254],[936,239],[973,302],[964,306],[991,356],[834,440],[816,400],[794,414]],
  [[202,715],[483,590],[479,584],[650,510],[675,556],[665,561],[697,620],[493,729],[486,716],[384,777],[365,799],[333,811],[297,810],[263,793],[242,753],[222,762]],
  [[1171,754],[1398,656],[1480,830],[1214,833]],
];

function inside(x, y, polygon) {
  let contained = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [ax, ay] = polygon[i];
    const [bx, by] = polygon[j];
    if ((ay > y) !== (by > y) && x < ax + (bx - ax) * (y - ay) / (by - ay)) contained = !contained;
  }
  return contained;
}

// Interpolate only ground points. Inverse squared distance to the four nearest
// observations keeps an isolated low road from pulling down the whole campus.
function estimateMm(x, y) {
  const nearest = [];
  for (const [px, py, mm] of SPOTS) {
    const d2 = (x - px) ** 2 + (y - py) ** 2;
    if (!d2) return mm;
    if (nearest.length === 4 && d2 >= nearest[3].d2) continue;
    let pos = 0;
    while (pos < nearest.length && nearest[pos].d2 <= d2) pos++;
    nearest.splice(pos, 0, { d2, mm });
    if (nearest.length > 4) nearest.pop();
  }
  let sum = 0, weight = 0;
  for (const spot of nearest) {
    sum += spot.mm / spot.d2;
    weight += 1 / spot.d2;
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
        const centerY = (Math.floor(i / cols) + 0.5) * CAMPUS.cell;
        ramp[i] = Math.round((centerY - endY) / (y - endY) * 1000);
      }
    }
  }
}

function makeTerrain() {
  // Zero marks blocked cells. No building floors or pond bottoms in the surface.
  const { inlet, inside: entry, insideMm, crestMm } = FRONT_GATE;
  const ground = new Uint16Array(cols * rows);
  const ramp = new Uint16Array(ground.length);
  for (let i = 0; i < ground.length; i++) {
    const x = (i % cols + 0.5) * CAMPUS.cell;
    const y = (Math.floor(i / cols) + 0.5) * CAMPUS.cell;
    if (!inside(x, y, perimeter) || obstacles.some((polygon) => inside(x, y, polygon))) continue;
    ground[i] = estimateMm(x, y);
    // Grade the frontage up to the gate. Otherwise the low pond-road spots
    // extrapolate through the shoulder and pool alongside the crest first.
    if (y > entry[1] && x > 1128 && x < 1218) {
      const t = (y - entry[1]) / (inlet[1] - entry[1]);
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
