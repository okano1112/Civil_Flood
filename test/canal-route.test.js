import test from "node:test";
import assert from "node:assert/strict";
import { canalRoute, canalSample, initialInput, withStage } from "../src/simulation/canalRoute.js";
import { campusFlood } from "../src/simulation/campusFlood.js";
import { MAX_STREET_MM } from "../src/simulation/campusSurvey.js";

const station = { dataStatus: "fresh", unit: "m", verticalDatum: "MSL", online: true,
  bank: 0.8, waterLevel: 0.16, measuredAt: 1712222222222 };
const source = initialInput(canalSample(station));

test("อ่านค่าชุดเดียวกับหน้าคลองได้แม้ต่ำกว่าช่วง CSV และไม่แก้ต้นฉบับ", () => {
  const reading = { ...station };
  const input = initialInput(canalSample(reading));
  assert.equal(input.source, "station");
  assert.equal(input.waterCm, 16);
  assert.equal(input.measuredAt, station.measuredAt);
  assert.equal(canalRoute(input).targetMm, 0);
  const test = withStage(input, 40);
  assert.equal(test.waterCm, 120);
  assert.equal(input.waterCm, 16);
  assert.deepEqual(reading, station);
  reading.waterLevel = 1.17;
  assert.equal(input.waterCm, 16);
  assert.equal(canalRoute(initialInput(canalSample(reading))).targetMm, 370);
});

test("ไม่รับค่าเก่า ออฟไลน์ ผิดฐาน หรือเกินช่วง และยังสาธิตด้วยตลิ่งสมมติได้", () => {
  for (const invalid of [{ dataStatus: "stale" }, { dataStatus: "unavailable" }, { online: false },
    { verticalDatum: null }, { bank: null }, { unit: "cm" }, { bank: -2.1 }, { waterLevel: 3.1 }]) {
    assert.equal(canalSample({ ...station, ...invalid }), null);
  }
  const input = initialInput(canalSample(null));
  assert.equal(input.source, "example");
  assert.equal(input.bankCm, 80);
  assert.equal(input.waterCm, 65);
  assert.equal(canalRoute(input).targetMm, 0);
  assert.equal(canalRoute(initialInput(null, 40)).targetMm, 400);
  assert.equal(canalRoute(withStage(source, 145)).capped, true);
  assert.equal(canalRoute(withStage(source, 145)).targetMm, MAX_STREET_MM);
});

function finalFrame(input) {
  const route = canalRoute(input);
  const frame = route.frame(1);
  return campusFlood(frame.streetDepthMm, route.crestMm, route.exitCrestMm).frame(frame.campusProgress);
}

test("เปลี่ยนระดับคลองเทียบตลิ่งแล้วคำนวณถึงผังมหาวิทยาลัยโดยอัตโนมัติ", () => {
  for (const [stage, depth, a, b] of [[-15,0,false,false],[0,0,false,false],[1,10,false,false],
    [15,150,false,false],[25,250,true,false],[30,300,true,false],[40,400,true,true]]) {
    const result = finalFrame(withStage(source, stage));
    assert.equal(result.streetDepthMm, depth);
    assert.equal(result.headMm > 0, a);
    assert.equal(result.exitHeadMm > 0, b);
    assert.equal(result.cells > 0, a || b);
  }
  const shifted = initialInput(canalSample({ ...station, bank: 1.12, waterLevel: 1.27 }));
  assert.equal(canalRoute(shifted).targetMm, 150);
});

test("เมื่อเปลี่ยนค่าคลอง น้ำท่วมถนนก่อนผ่านประตูโดยไม่เล่นค่าคลองย้อนหลัง", () => {
  const reading = Object.freeze(withStage(source, 40));
  const route = canalRoute(reading);
  const phases = new Set();
  let last = route.frame(0);
  for (let step = 0; step <= 1000; step++) {
    const frame = route.frame(step / 1000);
    for (const key of Object.keys(last)) assert.ok(frame[key] >= last[key]);
    const { streetDepthMm, roadProgress, campusProgress } = frame;
    if (streetDepthMm > 248) assert.equal(roadProgress, 1);
    if (campusProgress > 0) assert.equal(streetDepthMm, 400);
    phases.add(!streetDepthMm ? "dry" : streetDepthMm <= 248 ? "street" : streetDepthMm <= 302 ? "A" : "AB");
    last = frame;
  }
  assert.deepEqual([...phases], ["dry","street","A","AB"]);
  assert.equal(last.campusProgress, 1);
  assert.equal(route.frame(0).streetDepthMm, 0);
  assert.deepEqual(route.frame(1), last);
  assert.equal(reading.waterCm, 120);
});

test("ความลึกถนนโดยตรงข้ามคลองได้ รวมถึงเสมอสันและกรณี B ล้นก่อน A", () => {
  for (const [roadMm, a, b] of [[0,false,false],[248,false,false],[249,true,false],[302,true,false],[303,true,true]]) {
    const input = { ...withStage(source, 40), roadMm };
    assert.equal(canalRoute(input).direct, true);
    const flood = finalFrame(input);
    assert.equal(flood.headMm > 0, a);
    assert.equal(flood.exitHeadMm > 0, b);
  }
  const custom = { ...withStage(source, 15), exitRiseMm: 100 };
  const flood = finalFrame(custom);
  assert.equal(flood.headMm > 0, false);
  assert.equal(flood.exitHeadMm > 0, true);
  assert.ok(flood.cells > 0);
  assert.equal(canalRoute({ ...custom, riseMm: 0 }).frame(0.4).roadProgress, 1);
});

test("ทดสอบถนนโดยตรงแล้วกลับไปผูกกับคลองเดิม รวมกรณีถนนแห้งและน้ำไม่ถึงสัน", () => {
  const input = { ...withStage(source, 15), roadMm: 0 };
  const dry = canalRoute(input);
  assert.equal(dry.targetMm, 0);
  assert.equal(dry.duration, 0);
  assert.deepEqual(dry.frame(1), { streetDepthMm: 0, roadProgress: 0, campusProgress: 0 });

  const linked = canalRoute({ ...input, roadMm: null });
  assert.equal(linked.direct, false);
  assert.equal(linked.targetMm, 150);
  assert.ok(linked.duration > 0);
  assert.ok(linked.frame(0.2).roadProgress > 0 && linked.frame(0.2).roadProgress < 1);
  assert.deepEqual(linked.frame(1), { streetDepthMm: 150, roadProgress: 1, campusProgress: 0 });
});

test("การเล่นภาพเริ่มเมื่อท่วมซอยหลังอาคาร 10 และปิดทางเข้าเฉพาะจุดได้", () => {
  const wet = canalRoute({ ...source, roadMm: 173 });
  assert.equal(wet.frame(1).campusProgress, 1);
  assert.equal(canalRoute({ ...source, roadMm: 173, excluded: ["D"] }).frame(1).campusProgress, 0);
  assert.equal(canalRoute({ ...source, roadMm: 504, excluded: ["A", "B", "D"] }).frame(1).campusProgress, 1);
  assert.equal(canalRoute({ ...source, roadMm: 503, excluded: ["A", "B", "D"] }).frame(1).campusProgress, 0);
});
