import assert from "node:assert/strict";
import test from "node:test";
import { BANK_CM, STAGE_PRESETS, STAGE_RANGE, scenarioAt, simulationStartStage } from "../src/simulation/model.js";
import {
  createSavedCase, formatSavedCasesCsv, readSavedCases, SAVED_CASE_LIMIT, writeSavedCases,
} from "../src/simulation/savedCases.js";

test("น้ำล้นขอบเมื่อระดับสมมติสูงกว่าขอบคลองเท่านั้น", () => {
  assert.equal(scenarioAt(STAGE_RANGE.initial).overflow, false);
  assert.deepEqual(scenarioAt(BANK_CM), {
    label: "น้ำเสมอขอบคลอง", tone: "neutral", deltaCm: 0, overflow: false,
  });
  assert.equal(scenarioAt(BANK_CM + 1).overflow, true);
  assert.equal(scenarioAt(15).deltaCm, 15);
});

test("ตัวอย่างและขอบช่วงใช้หน่วยเดียวกัน ส่วนค่าที่ไม่ถูกต้องถูกปฏิเสธ", () => {
  assert.deepEqual(STAGE_PRESETS.map(({ value }) => scenarioAt(value).tone), ["normal", "neutral", "warning"]);
  assert.equal(scenarioAt(STAGE_RANGE.min).deltaCm, -40);
  assert.equal(scenarioAt(STAGE_RANGE.max).deltaCm, 40);
  for (const value of [-41, 41, 1.5, "4", null, undefined, NaN, Infinity]) {
    assert.throws(() => scenarioAt(value), RangeError);
  }
});

test("ลิงก์จากการ์ด LINE เปิดฉากจำลองที่ระดับน้ำในช่วงของหน้า", () => {
  assert.equal(simulationStartStage("15"), 15);
  assert.equal(simulationStartStage("-10"), -10);
  assert.equal(simulationStartStage("0"), 0);
  for (const value of [null, "", "41", "-41", "1.5", "NaN"]) {
    assert.equal(simulationStartStage(value), STAGE_RANGE.initial);
  }
});

test("เก็บกรณีจำลอง ตรวจรูปแบบก่อนอ่าน และส่งออก CSV ที่มีคอลัมน์สำหรับนำเข้า", () => {
  let value = null;
  const storage = {
    getItem: () => value,
    setItem: (_key, next) => { value = next; },
  };
  const dry = createSavedCase({ name: '  คลอง, "ทดลอง"  ', stageCm: -15, sensorCm: 0 });
  const high = createSavedCase({ stageCm: 15, sensorCm: 100 });
  assert.notEqual(dry.id, high.id);
  assert.equal(high.name, "คลอง 15 ซม. / SPU 100 ซม.");
  assert.deepEqual(readSavedCases(storage), []);
  writeSavedCases([dry, high], storage);
  assert.deepEqual(readSavedCases(storage), [dry, high]);
  assert.equal(formatSavedCasesCsv([dry, high]),
    'name,canal_level_cm,campus_depth_cm\r\n"คลอง, ""ทดลอง""",-15,0\r\n"คลอง 15 ซม. / SPU 100 ซม.",15,100\r\n');

  value = JSON.stringify([dry, dry, { ...high, id: "wrong-name", name: "=1+1" },
    { ...high, id: "wrong-depth", sensorCm: -1 }, { ...high, id: "wrong-level", stageCm: "15" }, high]);
  assert.deepEqual(readSavedCases(storage), [dry, high]);
  value = "{";
  assert.deepEqual(readSavedCases(storage), []);
});

test("ป้องกันชื่อที่มีสูตร ข้อมูลนอกช่วง และรายการเกินเพดาน", () => {
  for (const name of [" =1+1 ", "+1", "-2", "@sum", "＝1+1", "ทดสอบ\nชื่อ", "ก".repeat(81)]) {
    assert.throws(() => createSavedCase({ name, stageCm: 0, sensorCm: 0 }), RangeError);
  }
  assert.throws(() => createSavedCase({ name: "กรณี", stageCm: 0, sensorCm: 101 }), RangeError);
  const tooMany = Array.from({ length: SAVED_CASE_LIMIT + 1 }, (_, index) => ({
    id: `test-${index}`, name: "ค่าจำลอง", stageCm: 0, sensorCm: 0,
  }));
  const blockedStorage = { setItem() { throw new Error("storage blocked"); } };
  assert.throws(() => writeSavedCases(tooMany, blockedStorage), RangeError);
  assert.throws(() => writeSavedCases(tooMany.slice(0, 1), blockedStorage), /storage blocked/);
});
