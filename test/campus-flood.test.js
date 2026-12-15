import assert from "node:assert/strict";
import test from "node:test";
import { CAMPUS, CAMPUS_POINTS, campusFlood, parseLevelCm, stationLevels } from "../src/simulation/campusFlood.js";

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
  const real = stationLevels(dry);
  const trial = campusFlood(parseLevelCm("0.95") - real.bankCm);
  assert.ok(trial.volume > 0);
  assert.equal(campusFlood(stationLevels(dry).stageCm).volume, 0);
});

test("ระดับไม่เกินขอบไม่มีน้ำไหลเข้า ค่าที่ขาดหายไม่ให้ผลว่าพื้นแห้ง", () => {
  for (const level of [-40, 0]) {
    const result = campusFlood(level);
    assert.equal(result.area, 0);
    assert.equal(result.volume, 0);
    assert.equal(result.depthAt(CAMPUS.inlet), 0);
  }
  for (const missing of [null, "", NaN, undefined, Infinity]) assert.equal(campusFlood(missing), null);
});

test("ทุกช่องที่มีน้ำเชื่อมถึงทางเข้า น้ำเว้นหลังคา บ่อ และพื้นที่นอกผัง", () => {
  let lastArea = 0;
  let lastVolume = 0;
  for (const stage of [1, 15, 25, 40, 120]) {
    const flood = campusFlood(stage);
    const { reached, cols, depth, area, volume } = flood;
    assert.equal(flood.depthAt(CAMPUS.inlet), stage);
    assert.ok(area >= lastArea && volume > lastVolume);
    lastArea = area;
    lastVolume = volume;
    let wet = 0;
    let total = 0;
    for (let i = 0; i < depth.length; i++) {
      if (!depth[i]) continue;
      wet++;
      total += depth[i] / 100;
      assert.ok(depth[i] <= stage && reached[i] > 0);
      if (reached[i] === 1) continue;
      assert.ok([i-1,i+1,i-cols,i+cols].some((n) => reached[n] === reached[i] - 1));
    }
    assert.equal(wet, area);
    assert.ok(Math.abs(volume - total) < 1e-6);
    assert.equal(flood.depthAt([1270,790]), 0);
    assert.equal(flood.depthAt([80,60]), 0);
    for (const { roof, point } of CAMPUS_POINTS) {
      assert.equal(flood.depthAt(roof), 0);
      if (stage === 40) assert.ok(flood.depthAt(point) > 0);
    }
  }
});
