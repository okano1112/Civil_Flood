// Illustration coordinates are in pixels on spu-bangkhen-aerial.jpg, not GIS coordinates.
// One cell represents a hypothetical 1 m². No surveyed terrain or flow times are available.
export const CAMPUS = { width: 1639, height: 960, cell: 4, inlet: [690, 340] };
const cols = Math.ceil(CAMPUS.width / CAMPUS.cell);
const rows = Math.ceil(CAMPUS.height / CAMPUS.cell);
const indexOf = ([x, y]) => Math.floor(y / CAMPUS.cell) * cols + Math.floor(x / CAMPUS.cell);

// Roof labels and nearby outdoor sampling points. The top-down reference has no 8 or 12.
export const CAMPUS_POINTS = [
  { id: 1, roof: [748, 719], point: [817, 650] },
  { id: 2, roof: [990, 810], point: [988, 783] },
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

// Synthetic ground rises away from the inlet, with a low swale across the central paths.
// Keep this separate from real water levels, bank thresholds and the alert pipeline.
function makeTerrain() {
  const terrain = new Float32Array(cols * rows).fill(Infinity);
  for (let i = 0; i < terrain.length; i++) {
    const x = (i % cols + 0.5) * CAMPUS.cell;
    const y = (Math.floor(i / cols) + 0.5) * CAMPUS.cell;
    if (!inside(x,y,perimeter) || obstacles.some((polygon) => inside(x,y,polygon))) continue;
    const distance = Math.hypot(x - CAMPUS.inlet[0], y - CAMPUS.inlet[1]);
    const swale = Math.abs(y - 345 - 0.8 * (x - 690) - 32 * Math.sin(x / 55));
    const relief = 2.7 * Math.sin(x / 40) * Math.cos(y / 35) + 1.1 * Math.sin((x + y) / 16);
    terrain[i] = Math.max(0, distance * 0.034 + Math.min(4, swale / 35) + relief - 2.8);
  }
  terrain[indexOf(CAMPUS.inlet)] = 0;
  return terrain;
}

let terrain;
export function campusFlood(stageCm) {
  if (!Number.isFinite(stageCm)) return null;
  const depth = new Float32Array(cols * rows);
  const reached = new Uint16Array(depth.length);
  const order = new Uint32Array(depth.length);
  let area = 0;
  let volume = 0;
  if (stageCm > 0) {
    terrain ??= makeTerrain();
    const inlet = indexOf(CAMPUS.inlet);
    order[area++] = inlet;
    reached[inlet] = 1;
    // Flood-fill only connected low ground. The edge of the grid is outside the perimeter.
    for (let cursor = 0; cursor < area; cursor++) {
      const i = order[cursor];
      depth[i] = stageCm - terrain[i];
      volume += depth[i] / 100;
      for (const next of [i - 1, i + 1, i - cols, i + cols]) {
        if (!reached[next] && terrain[next] < stageCm) {
          reached[next] = reached[i] + 1;
          order[area++] = next;
        }
      }
    }
  }
  return {
    cols, rows, area, volume, depth, reached, order,
    maxStep: area ? reached[order[area - 1]] : 0,
    depthAt: (point) => depth[indexOf(point)],
  };
}

// A public reading may drive the illustration only when the two values are comparable.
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
