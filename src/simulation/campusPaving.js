// Ground plan in the same 1950 px survey frame as the flood grid. 1 m ≈ 4.64 px.
// Paint this layer once, below the water, architecture, planting and entrance signs.
const asphalt = "#78848c";
const stripe = "#f7f6e5";
const lawn = "#95b86a";
const kerb = "#f2eee1";
const halfTurn = Math.PI;

function path(ctx, d, fill, edge, width = 1) {
  const shape = new Path2D(d);
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill(shape);
  }
  if (edge) {
    ctx.strokeStyle = edge;
    ctx.lineWidth = width;
    ctx.stroke(shape);
  }
}

function block(ctx, x, y, w, h, color, radius = 0) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.fill();
}

function marking(ctx, d, width = 1, dash = [], color = stripe) {
  ctx.setLineDash(dash);
  path(ctx, d, null, color, width);
  ctx.setLineDash([]);
}

function arrow(ctx, x, y, angle = 0, scale = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(scale, scale);
  path(ctx, "M-8 -1H1L0 -3.4L9 0L0 3.4L1 1H-8Z", stripe);
  ctx.restore();
}

function crossing(ctx, x, y, count, rotation = 0) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rotation);
  for (let i = 0; i < count; i++) block(ctx, i * 4, 0, 2.1, 10, stripe);
  ctx.restore();
}

function roads(ctx) {
  // Two-way route around 11, rear service road and connection between 9 and 10.
  const perimeter = [
    ["M912 405L913 322Q913 305 894 305L314 295Q291 294 291 319L293 385L309 451Q321 497 381 497L877 502Q911 502 911 477Z", 30],
    ["M912 410L1295 395L1582 389Q1634 387 1634 426L1641 1218", 30],
    ["M1359 393L1352 140Q1351 121 1370 121", 28],
    ["M1112 150V115H1630", 26],
    ["M1616 121L1619 292Q1619 310 1638 310", 23],
  ];
  // A single continuous apron keeps driveway junctions free of crossing kerbs.
  const drives = [
    // Gate between 2 and the pond. The left lane turns into lot 8/1.
    "M1265 993Q1275 984 1268 951L1261 840Q1260 829 1249 822L1213 804L1226 771L1250 781Q1275 790 1277 766L1278 425Q1278 410 1258 405L1255 395H1331V405Q1315 408 1315 425L1316 864Q1316 879 1330 879H1606Q1623 879 1623 861L1640 861V925H1622Q1622 905 1604 905H1336Q1317 905 1322 925L1340 993Q1344 1029 1355 1039Z",
    // Lot 8/2 and inclined lot 8/1. Parking aisles join the inner boulevard.
    "M964 411L1133 405L1136 518L1269 580L1269 740Q1269 765 1287 769V820L1255 823L1225 805L1213 821L1048 732Q1031 723 1021 741L980 812L940 794L996 693L981 556L963 513Z",
    "M1138 528L1270 588L1270 740L1288 740V786L1260 794L1084 693Z",
    "M1610 296L1763 293L1767 389L1611 394Z",
    // Parking by the side entrance of 5 and scooter entrance along the pond road.
    "M1309 400H1365V453H1309ZM1309 512H1350V596H1309Z",
    "M1347 691L1616 687L1618 853H1571Q1561 878 1581 890H1508Q1536 881 1526 854L1352 859Z",
    "M1398 881Q1410 879 1417 871L1424 867H1494L1507 877L1513 882ZM1363 883V869H1395V883Z",
  ];
  ctx.lineJoin = "round";
  ctx.lineCap = "butt";
  for (const [extra, color] of [[11, "#d8d6c9"], [6, kerb], [2, "#57646b"], [0, asphalt]]) {
    for (const [d, width] of perimeter) path(ctx, d, null, color, width + extra);
    for (const d of drives) path(ctx, d, color, extra ? color : null, extra);
  }
  // Dashed dividers, stop bars and lane direction following the surveyed arrows.
  marking(ctx, "M331 295L872 304M334 484Q350 497 388 497L878 502M934 409L1270 396M1325 394L1584 388Q1634 387 1634 426L1638 863M1639 912L1640 1186", 1.1, [10, 9]);
  marking(ctx, "M1295 424L1294 840Q1292 923 1316 1000M1277 839Q1277 916 1300 993M1313 878Q1310 898 1332 1008", 1.15, [13, 8]);
  marking(ctx, "M1328 892H1611", 1.15, [], "#f6d58c");
  marking(ctx, "M1340 880H1609M1340 903H1609", 0.8, [6, 6]);
  marking(ctx, "M1271 832L1309 831M1612 880V903M1626 1188H1653", 2.3);
  marking(ctx, "M1268 951L1261 843Q1261 829 1249 822L1220 807M1324 931L1339 992M1619 943L1623 1184M1315 645L1316 856", 3);
  marking(ctx, "M1268 951L1261 843Q1261 829 1249 822L1220 807M1324 931L1339 992M1619 943L1623 1184M1315 645L1316 856", 3, [8, 8], "#bb5f50");
  for (const x of [453, 686, 840]) arrow(ctx, x, 498, 0);
  for (const x of [985, 1185, 1410, 1550]) {
    const y = 409 - (x - 934) * 0.036;
    arrow(ctx, x, y - 7);
    arrow(ctx, x, y + 7, halfTurn);
  }
  for (const y of [451, 541, 661, 735, 814]) {
    arrow(ctx, 1286, y, -halfTurn / 2);
    arrow(ctx, 1304, y, -halfTurn / 2);
  }
  for (const x of [1281, 1296, 1312]) arrow(ctx, x, 939, -1.77);
  for (const x of [1373, 1445, 1518, 1587]) {
    arrow(ctx, x, 886, 0, 0.9);
    arrow(ctx, x, 899, halfTurn, 0.9);
  }
  for (const y of [478, 622, 760, 1004, 1112]) arrow(ctx, 1638, y, halfTurn / 2);
  crossing(ctx, 1339, 881, 6, halfTurn / 2);
  crossing(ctx, 1280, 750, 9);
  crossing(ctx, 1623, 694, 7);
  crossing(ctx, 1008, 395, 7, halfTurn / 2);
  crossing(ctx, 397, 485, 7, halfTurn / 2);
}

const paint = ["#f5f3ed", "#c4ccd0", "#394856", "#eef3f4", "#a9bbc6", "#253944", "#b84b3b", "#ebebe6"];

// Deterministic placement and paint keep vehicles stationary through redraws.
function car(ctx, x, y, angle, index) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  const color = paint[index % paint.length];
  block(ctx, -3.2, -8.6, 8.8, 20.5, "#23344458", 2.5);
  block(ctx, -4.2, -9.6, 8.4, 19.2, "#293743", 2.1);
  block(ctx, -4, -9.5, 8, 18.4, color, 1.9);
  block(ctx, -3.5, -6.2, 7, 12.6, "#223643", 1.7);
  block(ctx, -2.9, -2.5, 5.8, 6.6, color, 1);
  block(ctx, -3.6, 7.2, 1.7, 1, "#b44231");
  block(ctx, 2, 7.2, 1.7, 1, "#b44231");
  block(ctx, -3.4, -8.6, 6.8, 0.85, "#ffffffbe");
  marking(ctx, "M-2 -5.1H2M-2 -1.7V2.9", 0.7, [], "#ffffff87");
  ctx.restore();
}

function parkingRow(ctx, x, y, angle, count, seed, pitch = 11) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  const width = count * pitch;
  block(ctx, 0, 0, width, 22.5, "#24384b1c");
  block(ctx, 0, 0, width, 0.8, "#f0eee0b0");
  for (let i = 0; i <= count; i++) {
    block(ctx, i * pitch, 0, 0.8, 22.5, "#f0eee0dc");
    if (i === count) break;
    const mid = (i + 0.5) * pitch;
    block(ctx, mid - 3.1, 2, 6.2, 1.1, "#bcc1c0");
    const key = (seed + i * 37 + i * i * 13) % 101;
    if (key < 55) car(ctx, mid, 11.6, key % 2 ? halfTurn : 0, key);
  }
  ctx.restore();
}

function lots(ctx) {
  const diagonal = Math.atan(0.535);
  parkingRow(ctx, 964, 465, -halfTurn / 2, 4, 11);
  parkingRow(ctx, 1013, 441, -0.03, 9, 58, 10.4);
  parkingRow(ctx, 1107, 438, halfTurn - 0.03, 9, 34, 10.4);
  parkingRow(ctx, 1102, 510, halfTurn, 13, 43, 10.3);
  parkingRow(ctx, 1009, 517, 0, 7, 62, 10.4);
  parkingRow(ctx, 1137, 518, 0.437, 13, 96);
  parkingRow(ctx, 1139, 598, 0.43, 10, 2);
  parkingRow(ctx, 1239, 640, halfTurn + 0.43, 10, 67);
  parkingRow(ctx, 1079, 654, diagonal, 19, 31, 10.8);
  parkingRow(ctx, 1260, 749, halfTurn + diagonal, 19, 78, 10.8);
  parkingRow(ctx, 1212, 811, halfTurn + diagonal, 16, 46, 10.9);
  parkingRow(ctx, 1006, 546, 1.36, 4, 27);
  parkingRow(ctx, 1347, 515, halfTurn / 2, 7, 64);
  parkingRow(ctx, 1348, 416, halfTurn / 2, 3, 59);
  for (const [x,y] of [[1189,763], [1136,733], [1060,692]]) arrow(ctx, x, y, halfTurn + diagonal);
  arrow(ctx, 1054, 638, -1.08);
  arrow(ctx, 1120, 457, -halfTurn / 2);
  arrow(ctx, 1356, 238, -halfTurn / 2);
  arrow(ctx, 911, 455, -halfTurn / 2);
  arrow(ctx, 304, 431, 1.33);
  // Tiled walk linking Engineering to the refectory, beside the copy centre.
  block(ctx, 1641, 305, 116, 77, "#bdc1b9", 4);
  for (let x = 1648; x < 1757; x += 11) block(ctx, x, 305, 0.85, 77, "#d4d3c6");
  for (let y = 315; y < 382; y += 11) block(ctx, 1641, y, 116, 0.85, "#d4d3c6");
  path(ctx, "M1641 324H1757M1641 364H1757", null, "#dfe0d2", 2);
  // Narrow traffic islands and parallel white concrete wheel stops.
  for (const d of [
    "M966 514H1099", "M1270 582V715", "M1268 428V564",
    "M1079 604L1097 571", "M1064 665L1081 631", "M1329 768V791",
  ]) {
    ctx.lineCap = "round";
    marking(ctx, d, 11, [], kerb);
    marking(ctx, d, 8, [], "#739a55");
    ctx.lineCap = "butt";
  }
  // Bollards and storm inlets along the low side of the pond road.
  for (let y = 686; y < 716; y += 6) {
    block(ctx, 1261, y + 1, 3, 3, "#324443", 1.5);
    block(ctx, 1260, y, 3, 3, "#fcd081", 1.5);
  }
  for (let x = 1354; x < 1608; x += 50) {
    block(ctx, x, 903, 6, 2.3, "#47545d");
    for (let i = 1; i < 6; i++) block(ctx, x + i, 903, 0.32, 2.3, "#acb5b6");
  }
  car(ctx, 1285, 606, 0, 3);
  car(ctx, 1304, 694, 0, 2);
  car(ctx, 1638, 957, halfTurn, 6);
  car(ctx, 1477, 873, halfTurn / 2, 1);
  car(ctx, 788, 502, halfTurn / 2, 4);
}

function motorcycleLot(ctx) {
  ctx.save();
  ctx.translate(1347, 691);
  ctx.rotate(-0.017);
  // Six one-way aisles in two banks, separated by a raised planting strip.
  const colors = ["#28333b", "#b8e3e5", "#bb5144", "#f3ece2", "#233342", "#38546f"];
  for (let row = 0; row < 12; row++) {
    const y = [0,16,26,42,52,68,86,102,112,128,138,154][row];
    for (let i = 0; i < 65; i++) {
      if ((row > 6 && (i === 44 || i === 45)) || (row === 11 && i > 43 && i < 55)) continue;
      const x = 8 + i * 3.75;
      block(ctx, x, y, 0.48, 9.5, "#f3f4e69c");
      const slot = (i * 37 + row * 17 + i * row * 3 + i * i) % 113;
      if (slot > 48) continue;
      block(ctx, x + 1.2, y + 1.2, 2.7, 8.5, "#25324285", 1.25);
      block(ctx, x + 0.8, y + 0.7, 2.3, 8, "#2e3b46", 1);
      block(ctx, x + 0.65, y + (row % 2 ? 1 : 5), 2.5, 3.4, colors[slot % colors.length], 0.9);
    }
  }
  for (const [a,b,y] of [[2,207,77],[4,182,163],[223,265,163]]) {
    block(ctx, a, y, b - a, 8, kerb, 2);
    block(ctx, a + 1, y + 1, b - a - 2, 6, "#6d954f", 2);
  }
  for (const y of [12,38,64,98,124,150]) {
    for (const x of [52,133,197]) arrow(ctx, x, y, y === 150 ? halfTurn : 0, 0.54);
  }
  ctx.restore();
}

function futsalPitch(ctx) {
  ctx.save();
  ctx.translate(1057, 194);
  ctx.rotate(-0.029);
  block(ctx, -48, -69, 96, 138, "#a89b82", 3);
  block(ctx, -46, -67, 92, 134, "#437870", 2);
  for (let band = 0; band < 10; band++) {
    block(ctx, -39, -60 + band * 12, 78, 12, band % 2 === 0 ? "#68a667" : "#73ad69");
  }
  marking(ctx, "M-39 -60H39V60H-39ZM-39 0H39M-24 -60A24 24 0 0 0 24 -60M-24 60A24 24 0 0 1 24 60", 1.3);
  marking(ctx, "M-12 0A12 12 0 1 0 12 0A12 12 0 1 0 -12 0M-7 -60V-65H7V-60M-7 60V65H7V60", 1.25);
  for (const y of [-41, 0, 41]) block(ctx, -1.4, y - 1.4, 2.8, 2.8, stripe, 1.4);
  marking(ctx, "M-46 -67H46V67H-46Z", 2, [2, 5], "#2d5251");
  ctx.restore();
}

// Activity plaza in front of 11. Warm stone paving, curving paths and raised beds.
function courts(ctx) {
  path(ctx, "M415 516L841 519Q857 526 821 536L707 575Q695 635 738 707L645 655Z", "#a4ba72", kerb, 2);
  path(ctx, "M501 552Q527 551 551 534Q615 490 700 540Q670 566 680 631Q612 669 555 617Q533 584 501 576Z", "#dbb688", "#fcf1dd", 4);
  ctx.save();
  ctx.clip(new Path2D("M535 562Q539 537 576 527Q631 510 682 539L656 642Q578 660 535 562Z"));
  for (let x = 527; x < 708; x += 11) block(ctx, x, 511, 0.7, 146, "#b68c6e90");
  for (let y = 511; y < 660; y += 11) block(ctx, 528, y, 174, 0.7, "#b68c6e90");
  ctx.restore();
  ctx.lineCap = "round";
  const walk = "M702 580Q744 501 825 530M684 642Q680 597 694 569L781 551M690 644L730 651L823 709";
  marking(ctx, walk, 26, [], "#b99f7f");
  marking(ctx, walk, 22, [], "#f1e3cd");
  ctx.lineCap = "butt";
  path(ctx, "M702 570L757 547L807 534M480 534L448 520M680 652L714 685", null, "#ede4ca", 7);
  for (const [x, y, r] of [[509,552,28],[694,570,30],[683,643,33]]) {
    block(ctx, x - r, y - r, 2 * r, 2 * r, "#bd9c80", r);
    block(ctx, x - r + 2, y - r + 2, 2 * r - 4, 2 * r - 4, "#f4e7d4", r - 2);
    block(ctx, x - r * 0.55, y - r * 0.55, r * 1.1, r * 1.1, "#d4bea3", r);
    block(ctx, x - r * 0.36, y - r * 0.36, r * 0.72, r * 0.72, "#a6b673", r);
  }
  // Rear plaza beside the futsal pitch and the walkway to building 10.
  block(ctx, 919, 104, 85, 176, "#aec679", 4);
  path(ctx, "M949 100V139Q986 141 987 189L986 275Q986 287 1000 288H1156M1014 250V391", null, kerb, 14);
  path(ctx, "M949 100V139Q986 141 987 189L986 275Q986 287 1000 288H1156M1014 250V391", null, "#c5b296", 10);
  marking(ctx, "M1014 253L1014 390M1008 287H1151", 11, [5, 1.4], "#f1e7d6");
  block(ctx, 1070, 270, 57, 27, "#b0a28c", 3);
  block(ctx, 1072, 272, 53, 23, "#e4bc84", 1);
  futsalPitch(ctx);
  // Courtyard behind 2. Keep a setback for the pedestrian walk along the roof.
  path(ctx, "M986 777L1018 725Q1026 713 1040 722L1233 826Q1248 833 1249 850L1251 900Q1250 917 1231 906Z", lawn, kerb, 2);
  path(ctx, "M985 778L1244 915M1039 732L1241 841L1246 900", null, "#f8f0df", 7);
  // Central island on 8/1 and planting at the base of building 5.
  path(ctx, "M1139 516L1135 422Q1136 413 1149 413L1266 409Q1275 409 1274 424V575Z", lawn, kerb, 2);
  block(ctx, 1143, 454, 118, 42, "#729957", 12);
  block(ctx, 1147, 458, 110, 34, "#577f4e", 9);
  path(ctx, "M1163 474H1242", null, "#7a9e57", 3);
  path(ctx, "M1346 628H1396V685H1346ZM1443 645H1461L1483 620H1521L1550 643V680H1443ZM1597 635H1612V681H1597Z", lawn, kerb, 2);
}

export function drawPaving(ctx) {
  ctx.save();
  roads(ctx);
  courts(ctx);
  lots(ctx);
  motorcycleLot(ctx);
  ctx.restore();
}
