// SPU Bang Khen, "แบบแสดงระดับถนนภายในมหาวิทยาลัยศรีปทุม", A3 1:1,000.
// Spot levels interpreted as local metres and stored as integer mm, NOT MSL.
// [x, y] are approximate landmark matches on the illustration, not survey coordinates.
export const FRONT_GATE = {
  roadMm: 1021, crestMm: 1269, insideMm: 907,
  inlet: [1194, 838], inside: [1166, 786],
};
export const GATE_RISE_MM = FRONT_GATE.crestMm - FRONT_GATE.roadMm;
export const MAX_STREET_MM = 1000;

// First-floor spots are only comparisons. Multiple readings are distinct surveyed
// locations on the same building. No verified match for building 7 on the illustration.
export const FLOORS_MM = {
  1: [2052], 2: [1331], 3: [1939], 4: [1582], 5: [2591],
  6: [1875, 1953], 9: [2413], 10: [2230], 11: [2778, 2793],
};

// Road and parking spot chains, [illustration x, y, local elevation in mm].
// The surveyed gate itself is added separately so its assumed crest can be adjusted.
export const POND_TURN = [1150,746,855];
export const PARKING_TURN = [1098,706,958];
const inside = [...FRONT_GATE.inside, FRONT_GATE.insideMm];
export const ROAD_LINES = [
  // From the gate past 2, 5 and parking 8/1, continuing towards 9 and 10.
  [inside, [1134,714,907], [1110,670,937], [1086,622,1027], [1062,574,1100],
    [1038,526,1189], [1014,478,1269], [994,438,1349], [978,402,1222]],
  // Right turn along the pond, then the side road beside 4 and 5.
  [POND_TURN, [1206,722,867], [1270,694,927], [1330,666,1009], [1390,638,1079]],
  [[1506,834,1323], [1486,790,1208], [1466,750,1223], [1454,726,1156], [1442,702,1108], [1430,678,1087], [1390,638,1079],
    [1378,614,1068], [1354,566,1126], [1330,518,1155], [1314,466,1205],
    [1290,418,1188], [1262,362,1189], [1230,318,1189]],
  // Left turn behind building 2 into parking 8/1 and up towards 8/2.
  [PARKING_TURN, [1046,706,1077], [990,706,1172], [934,706,1240], [898,710,1273]],
  [[898,710,1273], [902,666,1323], [902,618,1375], [898,570,1364]],
  // Internal road in front of buildings 10 and 9.
  [[770,506,1323], [834,474,1292], [866,458,1215], [922,430,1236], [978,402,1222],
    [1014,386,1242], [1066,394,1223], [1110,370,1253], [1166,342,1223], [1214,318,1263]],
  // Higher road around 11 and the activity court.
  [[158,730,1695], [202,706,1546], [258,686,1606], [302,666,1666], [354,642,1691],
    [402,622,1761], [446,602,1736], [486,574,1747], [538,554,1722], [582,534,1584],
    [666,530,1567], [682,578,1632], [706,614,1615], [722,634,1645]],
  [[230,802,1549], [286,830,1524], [394,810,1580], [470,778,1650], [530,750,1695],
    [586,722,1680], [638,686,1642], [690,650,1640]],
];

const samples = [
  ...ROAD_LINES.flat(),
  // Parking in front of 5 is higher than the adjacent pond road.
  [1146,618,1442], [1214,590,1431], [1282,554,1429],
  [1174,686,1413], [1242,658,1422], [1310,622,1421],
  // 8/2, interior paths, court and gardens.
  [762,578,1222], [834,546,1201], [850,510,1232], [918,478,1332], [958,538,1322],
  [746,534,1448], [562,762,1750], [590,802,1730],
  [1422,634,1068], [1486,602,1068], [1562,730,1068], [1574,774,1068],
  [1578,818,1133], [1546,826,1110], [1602,834,1112],
  // Roads near the field and at the rear of 9, 10 and 6. Omit the two
  // ambiguous 0.473/0.518 spots, the 0.047 pond bottom and the BM benchmark.
  [742,494,1486], [786,470,1424], [822,450,1543], [726,458,1530],
  [1018,366,1545], [998,322,1478], [930,218,1193],
  [726,338,1450], [766,306,1300], [814,282,1280], [882,250,1250],
  [994,190,1240], [1066,158,1280], [1142,118,1263],
  [1226,282,1225], [1266,258,1225], [1326,230,1290],
];

// Intersections shared by two road chains should count only once in interpolation.
export const SPOTS = [...new Map(samples.map((point) => [point.join(","), point])).values()];
