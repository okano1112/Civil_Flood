import assert from "node:assert/strict";
import test from "node:test";
import { CAMPUS, MONITORING } from "../src/config.js";
import { debugMapLayer } from "../src/simulation/debugMap.js";

const canal = Object.freeze({ id: 22, name: "คลองบางบัว", lat: 13.857, lng: 100.588, waterLevel: 0.16 });
const river = Object.freeze({ ...MONITORING.riverStation, lat: 13.74, lng: 100.49, waterLevel: 0.66 });
const data = (layer, reading) => ({ snapshot: { [layer]: { simulated: true, ...reading } } });

test("ชั้นแผนที่จริงไม่เปลี่ยนเมื่อไม่มีการแทนค่า", () => {
  for (const [layer, station] of [["water",canal], ["river",river], ["roads",{ depth: 5 }]]) {
    const stations = Object.freeze([station]);
    const result = debugMapLayer(layer, stations, null);
    assert.equal(result.stations, stations);
    assert.equal(result.sample, null);
    for (const debug of [{ snapshot: { [layer]: station } }, { roadDepthMm: NaN }]) {
      assert.deepEqual(debugMapLayer(layer, stations, debug), { stations: [], sample: null });
    }
  }
});

test("แผนที่จำลองแสดงเฉพาะคลอง 22 โดยไม่มีค่าหรือพิกัดจากข้อมูลสด", () => {
  const neighbor = { ...canal, id: 52 };
  const stations = Object.freeze([canal, neighbor]);
  const debug = data("water", { id: 22, waterLevel: 0 });
  const view = debugMapLayer("water", stations, debug);
  assert.deepEqual(view.stations, []);
  assert.equal(view.sample.label, "0.00 ม.รทก.");
  assert.equal(view.sample.lat, MONITORING.primaryStationLocation.lat);
  assert.equal(view.sample.lng, MONITORING.primaryStationLocation.lng);
  assert.equal(canal.waterLevel, 0.16);
  assert.equal(debug.snapshot.water.lat, undefined);
  assert.equal(debugMapLayer("water", stations, data("water", { id: 52, waterLevel: 1 })).sample, null);
  const fallback = debugMapLayer("water", [], debug).sample;
  assert.deepEqual([fallback.lat, fallback.lng], [13.85806, 100.58656]);
});

test("สถานีแม่น้ำต้องตรงทั้งชื่อแม่น้ำและรหัส และไม่เดาพิกัดเมื่อข้อมูลขาด", () => {
  const otherRiver = { ...river, river: "คลองหลอด" };
  const otherCode = { ...river, code: "bma:77" };
  const stations = Object.freeze([river, otherRiver, otherCode]);
  for (const other of [otherRiver, otherCode, { ...river, waterLevel: NaN }]) {
    assert.equal(debugMapLayer("river", stations, data("river", other)).sample, null);
  }
  const debug = data("river", { ...MONITORING.riverStation, waterLevel: 2.94 });
  const view = debugMapLayer("river", stations, debug);
  assert.deepEqual(view.stations, []);
  assert.equal(view.sample.label, "2.94 ม.รทก.");
  assert.equal(view.sample.lat, undefined);
  const located = debugMapLayer("river", stations, data("river", { ...river, lat: 13.75 }));
  assert.equal(located.sample.lat, 13.75);
  const noPin = debugMapLayer("river", [], debug);
  assert.equal(noPin.sample.lat, undefined);
  assert.equal(noPin.sample.lng, undefined);
  assert.equal(noPin.sample.label, view.sample.label);
});

test("ถนนจำลองแสดงเป็นซม. ตรงหมุดอ้างอิง SPU และไม่ปนค่าถนนจริง", () => {
  const roads = Object.freeze([{ code: "test", depth: 10 }]);
  for (const [roadDepthMm, label] of [[0,"0.0 ซม."], [249,"24.9 ซม."], [303,"30.3 ซม."]]) {
    const { stations, sample } = debugMapLayer("roads", roads, { roadDepthMm });
    assert.deepEqual(stations, []);
    assert.equal(sample.lat, CAMPUS.lat);
    assert.equal(sample.lng, CAMPUS.lng);
    assert.equal(sample.label, label);
  }
});
