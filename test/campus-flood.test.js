import assert from "node:assert/strict";
import test from "node:test";
import {
  CAMPUS, CAMPUS_POINTS, CELL_M2, campusFlood, parseLevelCm, parseStreetMm, stationLevels,
} from "../src/simulation/campusFlood.js";
import {
  BUILDING_11_GATE, BUILDING_10_GATE, EXIT_GATE, EXIT_RISE_MM, FLOORS_MM, FRONT_GATE, GATE_RISE_MM, PARKING_TURN, POND_TURN, SPOTS,
} from "../src/simulation/campusSurvey.js";
import { FOOTPRINTS } from "../src/simulation/campusPlan.js";

// Isolate the original Phahonyothin gates when testing their crest boundaries.
const originalGates = (street, a, b) => campusFlood(street, a, b, { excluded: ["C", "D"] });
const station = {
  dataStatus: "fresh", online: true, bank: 0.8, waterLevel: 0.95, unit: "m", verticalDatum: "MSL",
};
const cellIndex = ([x, y], cols) => Math.floor(y / CAMPUS.cell) * cols + Math.floor(x / CAMPUS.cell);

test("ผังจริงใช้เฉพาะระดับน้ำและตลิ่งที่เทียบกันได้ ปัดทศนิยมเป็นเซนติเมตร", () => {
  assert.deepEqual(stationLevels(station), { waterCm: 95, bankCm: 80, stageCm: 15 });
  for (const bad of [{ dataStatus: "stale" }, { dataStatus: "unavailable" }, { online: false }, { unit: "cm" },
    { verticalDatum: null }, { bank: null }, { bank: NaN }, { waterLevel: null }, { waterLevel: Infinity }]) {
    assert.equal(stationLevels({ ...station, ...bad }), null);
  }
  assert.equal(stationLevels(undefined), null);
});

test("ค่าสาธิตเป็นเมตร ทศนิยมไม่เกินสองตำแหน่ง แยกจากค่าจริง", () => {
  for (const [text, cm] of [["0.95",95],[".01",1],["3",300],["-2",-200],["-0.35",-35],["0",0]]) {
    assert.equal(parseLevelCm(text), cm);
  }
  for (const invalid of ["", "0.001", "-2.01", "3.1", "1e1", "Infinity", "12cm", " ", null, NaN]) {
    assert.equal(parseLevelCm(invalid), null);
  }
  const dry = Object.freeze({ ...station, waterLevel: 0.16 });
  assert.equal(parseLevelCm("0.95") - stationLevels(dry).bankCm, 15);
  assert.equal(stationLevels(dry).stageCm, -64);
});

test("ความลึกบนถนนรับหน่วยเซนติเมตร ทศนิยมหนึ่งตำแหน่ง แปลงเป็นมิลลิเมตร", () => {
  for (const [text, mm] of [["0", 0], [".1", 1], ["24.8", 248], ["30", 300], ["100", 1000]]) {
    assert.equal(parseStreetMm(text), mm);
  }
  for (const bad of ["", " ", "-0.1", "24.81", "100.1", "1e1", "15cm", null, 15]) {
    assert.equal(parseStreetMm(bad), null);
  }
  for (const bad of [null, "", NaN, undefined, Infinity, -1, 0.5, 1001]) assert.equal(campusFlood(bad), null);
  for (const bad of [null, NaN, 1020, 1269.5, 2022]) assert.equal(campusFlood(300, bad), null);
  for (const bad of [null, NaN, 1021, 1323.5, 2023]) assert.equal(campusFlood(300, 1269, bad), null);
  assert.ok(campusFlood(300, 2021, 2022));
});

test("ผังและชั้นน้ำอิงกระดาษ A3 มาตราส่วน 1 ต่อ 1,000 และพิกัดจุดวัดเดียวกัน", () => {
  assert.equal(CAMPUS.width, 1950);
  assert.equal(CELL_M2, (CAMPUS.cell * 420 / CAMPUS.width) ** 2);
  assert.deepEqual(CAMPUS.inlet, [1316, 1000]);
  assert.deepEqual(FRONT_GATE.inside, [1296, 926]);
  assert.deepEqual(EXIT_GATE.inlet, [1639, 1190]);
  assert.deepEqual(EXIT_GATE.inside, [1641, 1126]);
  assert.deepEqual(CAMPUS_POINTS.map(({ id }) => id), Object.keys(FOOTPRINTS).map(Number));
  assert.equal(SPOTS.length, new Set(SPOTS.map(([x, y]) => [x, y].join(","))).size);
  const frame = campusFlood(1000).frame();
  for (const { id, roof, point } of CAMPUS_POINTS) {
    assert.equal(frame.groundAt(roof), 0, `อาคาร ${id}`);
    assert.ok(SPOTS.some(([x, y]) => point[0] === x && point[1] === y), `จุดวัด ${id}`);
  }
  for (const blocked of [FRONT_GATE.street, EXIT_GATE.street, [1478, 1001], [1243, 979], [955, 314]]) {
    assert.equal(frame.groundAt(blocked), 0, `พื้นที่กันน้ำ ${blocked}`);
    assert.equal(frame.depthAt(blocked), 0);
  }
});

test("น้ำต้องสูงเกินสันประตูหน้าใกล้อาคาร 2 จึงไหลเข้า แม้ถนนด้านในต่ำกว่า", () => {
  assert.equal(GATE_RISE_MM, 248);
  for (const level of [0, 247, 248]) {
    const result = originalGates(level).frame();
    assert.equal(result.area, 0);
    assert.equal(result.volume, 0);
    assert.equal(result.depthAt(CAMPUS.inlet), 0);
    assert.equal(result.depthAt(FRONT_GATE.inside), 0);
  }
  const trial = campusFlood(249);
  assert.equal(trial.frame(0).depthAt(CAMPUS.inlet), 1);
  assert.equal(trial.frame(0).depthAt(FRONT_GATE.inside), 0);
  assert.equal(trial.frame(0.05).depthAt([1353, 996]), 0);
  assert.equal(trial.frame().groundAt(FRONT_GATE.inlet), 1269);
  assert.equal(trial.frame().groundAt(FRONT_GATE.inside), 907);
  assert.equal(trial.frame().depthAt(FRONT_GATE.inside), 1270 - 907);
  assert.equal(originalGates(249, 1270).frame().cells, 0);
  assert.equal(campusFlood(250, 1270).frame().depthAt(CAMPUS.inlet), 1);
});

test("ใช้ผิวน้ำภายนอกเดียวกัน ประตู B ยังไม่ล้นเมื่อความลึกที่ A เท่ากับ 30.2 ซม.", () => {
  assert.equal(EXIT_GATE.roadMm, 1022);
  assert.equal(EXIT_RISE_MM, 301);
  for (const [street, headA, headB] of [[248, 0, -54], [301, 53, -1], [302, 54, 0], [303, 55, 1], [348, 100, 46]]) {
    const trial = campusFlood(street);
    assert.equal(trial.headMm, headA);
    assert.equal(trial.exitHeadMm, headB);
    for (const frame of [trial.frame(0), trial.frame()]) {
      assert.equal(frame.headMm, headA);
      assert.equal(frame.exitHeadMm, headB);
      assert.equal(frame.groundAt(EXIT_GATE.inlet), 1323);
      assert.equal(frame.groundAt(EXIT_GATE.inside), 1208);
      assert.equal(frame.depthAt(FRONT_GATE.inlet), Math.max(headA, 0));
      assert.equal(frame.depthAt(EXIT_GATE.inlet), Math.max(headB, 0));
    }
  }
});

test("ปรับสันประตูแยกกันได้ และน้ำจากอีกประตูอาจถึงถนนด้านในของประตูที่ยังไม่ล้น", () => {
  const both = campusFlood(348);
  const onlyB = campusFlood(348, 1490, 1323);
  const onlyA = campusFlood(348, 1269, 1369);
  assert.equal(originalGates(348, 1490, 1369).frame().cells, 0);
  assert.equal(campusFlood(348, 1490, 1368).frame(0).depthAt(EXIT_GATE.inlet), 1);
  for (const [trial, a, b] of [[both, 1269, 1323], [onlyB, 1490, 1323], [onlyA, 1269, 1369]]) {
    const initial = trial.frame(0);
    const final = trial.frame();
    assert.equal(initial.crestMm, a);
    assert.equal(initial.exitCrestMm, b);
    assert.equal(final.groundAt(FRONT_GATE.inlet), a);
    assert.equal(final.groundAt(EXIT_GATE.inlet), b);
    assert.equal(initial.depthAt(FRONT_GATE.inside), 0);
    assert.equal(initial.depthAt(EXIT_GATE.inside), 0);
    assert.equal(final.depthAt(FRONT_GATE.inside), 1369 - 907);
    assert.equal(final.depthAt(EXIT_GATE.inside), 1369 - 1208);
    assert.equal(final.depthAt(POND_TURN), 1369 - 855);
  }
});

test("เมื่อสัน B ต่ำกว่าพื้นด้านใน น้ำไม่ไหลข้ามพื้นที่สูงกว่าผิวน้ำ", () => {
  const trial = campusFlood(2, 1269, 1022);
  for (const t of [0, 0.5, 1]) {
    const frame = trial.frame(t);
    assert.equal(frame.depthAt(EXIT_GATE.inlet), 1);
    assert.equal(frame.depthAt(EXIT_GATE.inside), 0);
    assert.equal(frame.depthAt(FRONT_GATE.inside), 0);
    assert.ok(frame.depth.every((d) => d >= 0 && d <= 1023));
  }
});

test("ระดับสะสมตรงกับจุดถนนและลานจอดตามแบบ แยกพื้นชั้น 1 จากพื้นนอกอาคาร", () => {
  const { roof, point } = CAMPUS_POINTS.find(({ id }) => id === 2);
  const trial = campusFlood(310).frame();
  assert.deepEqual(FLOORS_MM[2], [1331]);
  assert.equal(trial.depthAt(point), 1331 - 907);
  assert.equal(trial.depthAt(roof), 0);
  assert.equal(trial.depthAt([1326, 893]), 1331 - 855); // ถนนเลียบสระ
  assert.equal(trial.depthAt([1250, 796]), 1331 - 958); // แยกเข้าลาน 8/1
  assert.equal(trial.depthAt([1382, 816]), 0); // ที่จอดรถระดับ 1.413 ม.
  const high = campusFlood(1000).frame();
  for (const [x, y, mm] of SPOTS) assert.equal(high.depthAt([x, y]), 2021 - mm, `จุด ${x},${y}`);
});

test("น้ำผ่านถนนด้านในแล้วถึงจุดต่ำเลียบสระก่อนแยกเข้าลาน 8/1", () => {
  const { cols, order, cells } = campusFlood(300).frame();
  const arrival = (point) => order.indexOf(cellIndex(point, cols));
  const entrance = arrival(FRONT_GATE.inside);
  const pondRoad = arrival(POND_TURN);
  const parking = arrival(PARKING_TURN);
  assert.equal(arrival(FRONT_GATE.inlet), 0);
  assert.ok(0 < entrance && entrance < pondRoad && pondRoad < parking && parking < cells);
});

test("น้ำเริ่มจากประตูที่ล้นเท่านั้น ไหลต่อเนื่องสี่ทิศและไม่บวกพื้นที่หรือปริมาตรซ้ำเมื่อบรรจบกัน", () => {
  for (const [street, a = 1269, b = 1323] of [[249], [300], [348], [348, 1490], [348, 1269, 1450], [504], [550], [1000]]) {
    const trial = campusFlood(street, a, b);
    const surface = 1021 + street;
    const gates = [];
    if (surface > a) gates.push(FRONT_GATE);
    if (surface > b) gates.push(EXIT_GATE);
    if (surface > BUILDING_11_GATE.crestMm) gates.push(BUILDING_11_GATE);
    if (surface > BUILDING_10_GATE.crestMm) gates.push(BUILDING_10_GATE);
    let lastVolume = 0;
    for (const progress of [0, 0.25, 0.5, 0.75, 1]) {
      const flood = trial.frame(progress);
      const { cols, cells, order, depth, area, volume, steps, step } = flood;
      assert.equal(flood.depthAt(FRONT_GATE.inlet), Math.max(0, surface - a));
      assert.equal(flood.depthAt(EXIT_GATE.inlet), Math.max(0, surface - b));
      const sources = new Set(gates.map((gate) => cellIndex(gate.inlet, cols)));
      if (progress === 0) {
        assert.equal(cells, sources.size);
        assert.deepEqual(new Set(order.slice(0, cells)), sources);
      }
      assert.ok(volume > lastVolume);
      lastVolume = volume;
      const seen = new Set();
      for (let k = 0; k < cells; k++) {
        const i = order[k];
        const ground = flood.groundAt([(i % cols) * CAMPUS.cell, Math.floor(i / cols) * CAMPUS.cell]);
        assert.ok(ground > 0 && depth[i] > 0 && !seen.has(i));
        assert.ok(ground + depth[i] <= surface);
        if (progress === 1) assert.equal(ground + depth[i], surface);
        assert.ok(steps[k] <= step && (k === 0 || steps[k - 1] <= steps[k]));
        if (!sources.has(i)) assert.ok([i - 1, i + 1, i - cols, i + cols].some((n) => seen.has(n)));
        seen.add(i);
      }
      assert.equal(area, depth.filter(Boolean).length * CELL_M2);
      assert.equal(area, seen.size * CELL_M2);
      const sumMm = depth.reduce((sum, mm) => sum + mm, 0);
      assert.ok(Math.abs(volume - sumMm / 1000 * CELL_M2) < 1e-6);
      assert.equal(flood.depthAt([1478, 1001]), 0);
      assert.equal(flood.depthAt([80, 60]), 0);
      for (const { roof, point } of CAMPUS_POINTS) {
        assert.equal(flood.depthAt(roof), 0);
        if (street === 1000 && progress === 1) assert.ok(flood.depthAt(point) > 0);
      }
    }
  }
});

test("C หน้า 11 และ D หลัง 10 ใช้จุดถนนในแปลนและเปิดเฉพาะเมื่อสูงกว่าสัน", () => {
  for (const [code, site, crest, threshold] of [["C", BUILDING_11_GATE, 1524, 503], ["D", BUILDING_10_GATE, 1193, 172]]) {
    const excluded = ["A", "B", "C", "D"].filter(c => c !== code);
    const run = depth => campusFlood(depth, 1269, 1323, { excluded });
    assert.equal(run(threshold).frame().cells, 0);
    const model = run(threshold + 1);
    const start = model.frame(0);
    assert.equal(start.cells, 1);
    assert.equal(start.groundAt(site.reference), crest);
    assert.equal(start.groundAt(site.inlet), crest);
    assert.equal(start.depthAt(site.inlet), 1);
    assert.equal(start.groundAt(site.street), 0);
    assert.equal(model.frame().depthAt(site.inside), Math.max(0, crest + 1 - site.insideMm));
    assert.ok(run(550).frame().depthAt(site.inside) > 0);
    assert.deepEqual(model.gates.filter(g => g.active).map(g => g.code), [code]);
  }
});

test("ปรับสัน C D และปิดทางน้ำเข้าทุกจุดได้โดยไม่เปลี่ยนระดับในแบบ", () => {
  const changed = { front11RiseMm: 220, rear10RiseMm: 450 };
  assert.deepEqual(campusFlood(230, 1269, 1323, changed).gates.filter(g => g.active).map(g => g.code), ["C"]);
  assert.equal(campusFlood(600, 1269, 1323, { excluded: ["A", "B", "C", "D"] }).frame().cells, 0);
  assert.equal(campusFlood(250, 1269, 1323, { rear10RiseMm: -1 }), null);
  assert.equal(campusFlood(250, 1269, 1323, { front11RiseMm: 1001 }), null);
  assert.deepEqual(campusFlood(230).gates.filter(g => g.active).map(g => g.code), ["D"]);
});
