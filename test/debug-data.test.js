import assert from "node:assert/strict";
import test from "node:test";
import { CAMPUS } from "../src/config.js";
import { simulationSnapshot, parseReading, riverReference, roadResult, siteRain } from "../src/simulation/debugData.js";
import { canalSample, initialInput, withStage } from "../src/simulation/canalRoute.js";
import { buildDebugCard, encodeDebugSample } from "../simulation-test/debug-card.js";

const fresh = { dataStatus: "fresh", online: true, measuredAt: 100, unit: "m", verticalDatum: "MSL" };
const water = Object.freeze({ ...fresh, waterLevel: 0.16, bank: 0.8, criticalLevel: 0.8, warningLevel: 0.6, trend: "up" });
const gauge = Object.freeze({ ...CAMPUS, ...fresh, hour1: 1.2, hour3: 4.5, hour24: 9 });
const initial = initialInput(null);
const project = (input, samples = {}) => simulationSnapshot(input, samples, 200);

test("applying canal readings updates the test view, active gates and the LINE card without mutating the public dashboard", () => {
  const input = withStage(initial, 40);
  const view = project(input, { water: { at: 250, reference: water }, river: { value: 3.05, bank: 2.8, at: 300 }, rainfall: { values: { hour1: 1.2 } } });
  assert.equal(view.water.waterStatus, "critical");
  assert.equal(view.water.trend, undefined);
  assert.equal(view.water.measuredAt, 250);
  assert.equal(view.river.waterLevel, 3.05);
  const { depth, gates } = roadResult(input);
  assert.deepEqual(gates, ["A", "B", "D"]);
  const sample = encodeDebugSample({ ...view, streetDepthMm: depth, rain: siteRain(view)?.hour1 });
  const card = buildDebugCard(sample, "https://example.org");
  for (const text of ["[ทดสอบจำลอง]", "คลองบางบัว 1.20", "40.0 ซม.", "เจ้าพระยา 3.05", "1.2 มม."]) {
    assert.ok(card.message.includes(text), text);
  }
  assert.equal(project(initial).water.waterLevel, 0.65);
  assert.equal(project(initial).river.waterLevel, 1.50);
  assert.equal(project(initial).rainfall[0].hour1, 0);
  assert.equal(view.water.bed, -1.60);
  assert.equal(water.waterLevel, 0.16);
  assert.equal(view.water.warningLevel, 0.70);
});

test("river and rainfall readings do not drive SPU flooding, even above the river bank", () => {
  const view = project(initial, { river: { value: 4, bank: 2.8, at: 300 }, rainfall: { values: { hour1: 25 }, at: 310 } });
  assert.equal(view.water.waterLevel, 0.65);
  assert.equal(view.river.simulated, true);
  assert.equal(siteRain(view).hour1, 25);
  assert.equal(roadResult(initial).depth, 0);
  assert.deepEqual(roadResult(withStage(initial, 15)).gates, []);
  assert.deepEqual(roadResult(withStage(initial, 25)).gates, ["A", "D"]);
  assert.deepEqual(roadResult(withStage(initial, 55)).gates, ["A", "B", "C", "D"]);
  assert.deepEqual(roadResult({ ...withStage(initial, 55), excluded: ["C", "D"] }).gates, ["A", "B"]);
  assert.equal(roadResult({ ...initial, roadMm: 300 }).direct, true);
});

test("rainfall overrides preserve zero and keep unedited windows separate from the station", () => {
  const view = project(initial, { rainfall: { values: { hour3: 0 }, at: 310 } });
  assert.equal(siteRain(view, "hour3").hour3, 0);
  assert.equal(siteRain(view, "hour1").hour1, 0);
  assert.equal(siteRain(view, "hour24").hour24, 0);
  assert.equal(view.lastRainUpdate, 310);
  assert.equal(siteRain({ rainfall: [{ ...gauge, online: false }, { ...gauge, dataStatus: "stale" }] }), undefined);
});

test("offline inputs remain visibly synthetic and use the local Bang Bua policy", () => {
  const input = initialInput(canalSample({ ...water, dataStatus: "stale" }));
  assert.equal(input.source, "example");
  const view = simulationSnapshot(input, {}, 200);
  assert.equal(view.water.simulated, true);
  assert.equal(view.water.waterStatus, "normal");
  assert.ok(Number.isFinite(view.water.lat) && Number.isFinite(view.water.lng));
  assert.equal(view.river.simulated, true);
  assert.equal(riverReference(view.river), 2.8);
  assert.equal(project(input, { water: { at: 300, reference: undefined } }).water.warningLevel, 0.70);
  assert.equal(view.water.criticalLevel, 0.80);
});

test("simulated bank and road remain independent of warning, critical and falling release", () => {
  let band = "normal";
  for (const [waterCm, expected] of [[69, "normal"], [70, "warning"], [79, "warning"],
    [80, "critical"], [79, "critical"], [76, "critical"], [75, "warning"], [69, "normal"]]) {
    const input = { ...initial, source: "test", waterCm, bankCm: 90 };
    const view = project(input, { water: { at: 300, reference: water, band } });
    band = view.water.waterStatus;
    assert.equal(band, expected);
    assert.equal(view.water.bank, 0.90);
    assert.equal(roadResult(input).depth, 0);
    const card = buildDebugCard(encodeDebugSample(view));
    assert.equal(card.band, expected);
    assert.equal(card.canalCm, waterCm);
    assert.ok(card.message.includes("ต่ำกว่าตลิ่ง " + (90 - waterCm) + " ซม."));
  }
});

test("reading editor distinguishes invalid text and out-of-range levels from zero", () => {
  for (const text of ["", " ", "3.01", "-2.01", "1.201", "1e2", "NaN"]) assert.equal(parseReading("water", text), null);
  assert.equal(parseReading("river", "-1.05"), -1.05);
  assert.equal(parseReading("water", "0"), 0);
  assert.equal(parseReading("canalRain", "-1"), null);
  assert.equal(parseReading("hour1", "1.23"), null);
  assert.equal(parseReading("hour3", "0.0"), 0);
});
