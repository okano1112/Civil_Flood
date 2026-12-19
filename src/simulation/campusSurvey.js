// SPU Bang Khen, "แบบแสดงระดับถนนภายในมหาวิทยาลัยศรีปทุม", A3 1:1,000.
// Spot levels interpreted as local metres and stored as integer mm, NOT MSL.
// All [x, y] coordinates are on the same survey sheet as campusPlan.js.
export const FRONT_GATE = {
  roadMm: 1021, crestMm: 1269, insideMm: 907,
  street: [1282, 1085], inlet: [1316, 1000], inside: [1296, 926],
};
// B is the vehicle exit on the other side of the pond. Use the first survey
// spot inside each opening as a provisional crest until the sill is measured.
export const EXIT_GATE = {
  roadMm: 1022, crestMm: 1323, insideMm: 1208,
  street: [1602, 1279], inlet: [1639, 1190], inside: [1641, 1126],
};
// C and D use nearby *road* spots as provisional entry elevations. The sheet
// gives no exterior road reading at either opening. Use A as the test datum.
export const BUILDING_11_GATE = {
  crestMm: 1524, insideMm: 1549,
  street: [308, 543], inlet: [338, 486], inside: [314, 458], reference: [382, 504],
};
export const BUILDING_10_GATE = {
  crestMm: 1193, insideMm: 1193,
  street: [1350, 84], inlet: [1350, 105], inside: [1349, 126], reference: [1349, 126],
};
export const GATES = [
  { code: "A", name: "ทางเข้า", site: FRONT_GATE, field: "riseMm" },
  { code: "B", name: "ทางออก", site: EXIT_GATE, field: "exitRiseMm" },
  { code: "C", name: "หน้าอาคาร 11", site: BUILDING_11_GATE, field: "front11RiseMm" },
  { code: "D", name: "หลังอาคาร 10", site: BUILDING_10_GATE, field: "rear10RiseMm" },
];
export function gateSettings(input = {}) {
  return GATES.map(({ code, name, site, field }) => {
    const datum = site.roadMm ?? FRONT_GATE.roadMm;
    const riseMm = input[field] ?? (site.crestMm - datum);
    const crestMm = datum + riseMm;
    return { code, name, site, field, riseMm, crestMm,
      thresholdMm: crestMm - FRONT_GATE.roadMm, enabled: !input.excluded?.includes(code) };
  });
}
export const GATE_RISE_MM = FRONT_GATE.crestMm - FRONT_GATE.roadMm;
export const EXIT_RISE_MM = EXIT_GATE.crestMm - EXIT_GATE.roadMm;
export const MAX_STREET_MM = 1000;

// First-floor spots are only comparisons. Multiple readings are distinct surveyed
// locations on the same building. No verified floor spots for the office or media centre.
export const FLOORS_MM = {
  1: [2052], 2: [1331], 3: [1939], 4: [1582], 5: [2591],
  6: [1875, 1953], 7: [1201], 9: [2413], 10: [2230], 11: [2778, 2793],
};

// Survey symbols manually digitised at [sheet x, sheet y, local elevation in mm].
// The crest at A is added separately. B also appears on the exit road chain.
export const POND_TURN = [1326,893,855];
export const PARKING_TURN = [1250,796,958];
const inside = [...FRONT_GATE.inside, FRONT_GATE.insideMm];
export const ROAD_LINES = [
  // From the gate past 2, 5 and parking 8/1, continuing towards 9 and 10.
  [inside, [1289,832,907], [1294,767,937], [1295,705,1027], [1295,645,1100],
    [1296,576,1189], [1296,519,1269], [1296,466,1349], [1296,394,1222]],
  // Right turn along the pond, then the side road beside 4 and 5.
  [POND_TURN, [1402,893,867], [1474,893,927], [1540,893,1009], [1608,893,1079]],
  [[...EXIT_GATE.inlet, EXIT_GATE.crestMm], [...EXIT_GATE.inside, EXIT_GATE.insideMm],
    [1641,1074,1223], [1641,1023,1156],
    [1641,979,1108], [1640,926,1087], [1635,861,1068], [1638,795,1126],
    [1636,725,1155], [1635,649,1205], [1635,566,1188], [1634,488,1189], [1633,414,1189]],
  // Left turn behind building 2 into parking 8/1 and up towards 8/2.
  [PARKING_TURN, [1190,763,1077], [1135,732,1172], [1061,694,1240], [1021,705,1273]],
  [[1021,705,1273], [1048,646,1323], [1078,593,1375], [1111,536,1364]],
  // Internal road in front of buildings 10 and 9.
  [[929,412,1448], [1029,405,1323], [1113,402,1292], [1155,400,1215], [1223,397,1236],
    [1296,394,1222], [1346,382,1242], [1379,396,1223], [1449,394,1253], [1517,391,1223], [1596,389,1263]],
  // Higher road around 11 and the activity court.
  [[287,309,1695], [354,301,1546], [409,301,1606], [465,302,1666], [521,304,1691],
    [576,304,1761], [632,304,1736], [687,306,1747], [743,307,1722], [799,309,1584],
    [871,310,1567], [900,384,1632], [898,437,1615], [897,480,1645]],
  [[302,398,1605], [314,458,1549], [382,504,1524], [492,497,1580], [591,501,1650],
    [669,503,1695], [733,504,1680], [803,506,1642], [870,507,1640]],
  // Rear lane behind 10 on Soi Bang Bua, climbing towards the internal road.
  [[1115,117,1450], [1172,113,1300], [1233,116,1280], [1307,118,1250], [1349,126,1193], [1424,121,1240],
    [1518,121,1280], [1608,116,1263]],
  [[1349,126,1193], [1343,275,1478], [1345,354,1545]],
];

const samples = [
  ...ROAD_LINES.flat(),
  // Parking in front of 5 is higher than the adjacent pond road.
  [1386,731,1442], [1471,721,1431], [1552,729,1429],
  [1382,816,1413], [1468,814,1422], [1557,812,1421],
  // 8/2, interior paths, activity court and gardens.
  [985,479,1222], [1084,488,1201], [1111,453,1232], [1202,443,1332], [1202,517,1322],
  [611,557,1750], [594,607,1730],
  [1689,684,1068], [1730,708,1068], [1730,760,1068], [1727,836,1068], [1683,871,1068],
  [1743,965,1068], [1743,1093,1068], [1735,1176,1133], [1700,1192,1110], [1758,1219,1112],
  // Roads near the field and at the rear of 9, 10 and 6. Omit the two
  // ambiguous 0.473/0.518 spots, the 0.047 pond bottom and the BM benchmark.
  [1157,378,1486], [1203,378,1424], [1249,378,1543],
  [1157,332,1530], [1206,332,1526], [1255,332,1519],
  [1614,190,1239], [1623,366,1225], [1661,330,1225], [1703,364,1225], [1722,318,1290],
];

// Intersections shared by two road chains should count only once in interpolation.
export const SPOTS = [...new Map(samples.map((point) => [point.join(","), point])).values()];
