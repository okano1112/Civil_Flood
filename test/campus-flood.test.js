import assert from "node:assert/strict";
import test from "node:test";
import {
  CAMPUS, CAMPUS_POINTS, CELL_M2, campusFlood, parseLevelCm, parseStreetMm, stationLevels,
} from "../src/simulation/campusFlood.js";
import { FLOORS_MM, FRONT_GATE, GATE_RISE_MM, PARKING_TURN, POND_TURN, SPOTS } from "../src/simulation/campusSurvey.js";
import { FOOTPRINTS } from "../src/simulation/campusPlan.js";

const station = {
  dataStatus: "fresh", online: true, bank: 0.8, waterLevel: 0.95, unit: "m", verticalDatum: "MSL",
};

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
});

test("ผังและชั้นน้ำอิงกระดาษ A3 มาตราส่วน 1 ต่อ 1,000 และพิกัดจุดวัดเดียวกัน", () => {
  assert.equal(CAMPUS.width, 1950);
  assert.equal(CELL_M2, (CAMPUS.cell * 420 / CAMPUS.width) ** 2);
  assert.deepEqual(CAMPUS.inlet, [1316, 1000]);
  assert.deepEqual(FRONT_GATE.inside, [1296, 926]);
  assert.deepEqual(CAMPUS_POINTS.map(({ id }) => id), Object.keys(FOOTPRINTS).map(Number));
  assert.equal(SPOTS.length, new Set(SPOTS.map(([x, y]) => [x, y].join(","))).size);
  const frame = campusFlood(1000).frame();
  for (const { id, roof, point } of CAMPUS_POINTS) {
    assert.equal(frame.groundAt(roof), 0, `อาคาร ${id}`);
    assert.ok(SPOTS.some(([x, y]) => point[0] === x && point[1] === y), `จุดวัด ${id}`);
  }
  for (const blocked of [FRONT_GATE.street, [1478, 1001], [1243, 979], [955, 314]]) {
    assert.equal(frame.groundAt(blocked), 0, `พื้นที่กันน้ำ ${blocked}`);
  }
});

test("น้ำต้องสูงเกินสันประตูหน้าใกล้อาคาร 2 จึงไหลเข้า แม้ถนนด้านในต่ำกว่า", () => {
  assert.equal(GATE_RISE_MM, 248);
  for (const level of [0, 247, 248]) {
    const result = campusFlood(level).frame();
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
  assert.equal(campusFlood(249, 1270).frame().cells, 0);
  assert.equal(campusFlood(250, 1270).frame().depthAt(CAMPUS.inlet), 1);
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
  const arrival = ([x, y]) => order.indexOf(Math.floor(y / CAMPUS.cell) * cols + Math.floor(x / CAMPUS.cell));
  const entrance = arrival(FRONT_GATE.inside);
  const pondRoad = arrival(POND_TURN);
  const parking = arrival(PARKING_TURN);
  assert.equal(arrival(FRONT_GATE.inlet), 0);
  assert.ok(0 < entrance && entrance < pondRoad && pondRoad < parking && parking < cells);
});

test("น้ำไหลต่อเนื่องจากประตูสี่ทิศ เว้นอาคารและสระ พื้นที่และปริมาตรถูกต้องระหว่างเล่น", () => {
  for (const street of [249, 300, 1000]) {
    const trial = campusFlood(street);
    let lastVolume = 0;
    for (const progress of [0, 0.25, 0.5, 0.75, 1]) {
      const flood = trial.frame(progress);
      const { cols, cells, order, depth, area, volume } = flood;
      assert.equal(flood.depthAt(CAMPUS.inlet), street - 248);
      assert.ok(volume > lastVolume);
      lastVolume = volume;
      const seen = new Set();
      for (let k = 0; k < cells; k++) {
        const i = order[k];
        assert.ok(depth[i] > 0 && !seen.has(i));
        if (k) assert.ok([i - 1, i + 1, i - cols, i + cols].some((n) => seen.has(n)));
        seen.add(i);
      }
      assert.equal(area, depth.filter(Boolean).length * CELL_M2);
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
