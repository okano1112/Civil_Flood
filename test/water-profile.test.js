import assert from "node:assert/strict";
import test from "node:test";
import { buildWaterProfile, getCanalBank, layoutWaterProfileLabels } from "../src/lib/waterProfile.js";

test("groups a shared threshold and keeps the scale steady for readings between station references", () => {
  const station = { waterLevel: 0.13, bank: 0.8, warning: 0.8, critical: 1, bed: -1.6 };
  const profile = buildWaterProfile(station);

  assert.deepEqual(profile.references, [
    { value: 1, kinds: ["critical"] },
    { value: 0.8, kinds: ["bank", "warning"] },
    { value: -1.6, kinds: ["bed"] },
  ]);
  assert.deepEqual(profile.bankComparison, { kind: "below", distance: 0.67 });
  assert.deepEqual(buildWaterProfile({ ...station, waterLevel: 0.9 }).scale, profile.scale);
  assert.deepEqual(buildWaterProfile({ ...station, waterLevel: 0.9 }).bankComparison, { kind: "above", distance: 0.1 });
  assert.deepEqual(buildWaterProfile({ ...station, waterLevel: 0.804 }).bankComparison, { kind: "level", distance: 0 });
  assert.ok(profile.scale.min < station.bed && profile.scale.max > station.critical);
});

test("retains negative and zero measurements and tolerates missing references or extreme finite values", () => {
  assert.equal(buildWaterProfile({ waterLevel: null }), null);
  assert.equal(buildWaterProfile({ waterLevel: Infinity }), null);

  const negative = buildWaterProfile({ waterLevel: -0.6, warning: 0, bed: null });
  assert.equal(negative.waterLevel, -0.6);
  assert.equal(negative.bankComparison, null);
  assert.deepEqual(negative.references, [{ value: 0, kinds: ["warning"] }]);
  assert.equal(buildWaterProfile({ waterLevel: 0 }).waterLevel, 0);

  const extreme = buildWaterProfile({ waterLevel: Number.MAX_VALUE, bed: -Number.MAX_VALUE });
  assert.equal(extreme.scale.min, -Number.MAX_VALUE);
  assert.equal(extreme.scale.max, Number.MAX_VALUE);
  assert.ok(extreme.scale.ticks.every(Number.isFinite));
  assert.ok(extreme.scale.ticks.length <= 9);
});

test("river scale keeps comparable elevations near the bank without adding a bed or thresholds", () => {
  const river = (waterLevel, bank) => buildWaterProfile({ waterLevel, bank }, { minBelowBank: 3 });
  const normal = river(1.21, 2.8);
  for (const level of [0, 0.48, 2.3, 2.79, 2.8, 3.05]) {
    const profile = river(level, 2.8);
    assert.deepEqual(profile.scale, normal.scale);
    assert.deepEqual(profile.references, [{ value: 2.8, kinds: ["bank"] }]);
  }
  assert.deepEqual(river(3.05, 2.8).bankComparison, { kind: "above", distance: 0.25 });
  assert.ok(river(-0.2, 2.8).scale.min <= -0.2);
  assert.deepEqual(river(1.21, null), buildWaterProfile({ waterLevel: 1.21 }));
});

test("separates near or coincident labels while preserving their actual elevations", () => {
  const markers = [
    { kind: "bed", y: 97 },
    { kind: "water", y: 36 },
    { kind: "bank", y: 36 },
    { kind: "warning", y: 38 },
    { kind: "critical", y: 28 },
  ];
  const area = { top: 20, bottom: 90, gap: 17 };
  const labels = layoutWaterProfileLabels(markers, area);

  assert.deepEqual(labels.map(({ kind, y }) => [kind, y]), [
    ["critical", 28], ["water", 36], ["bank", 36], ["warning", 38], ["bed", 97],
  ]);
  assert.deepEqual(labels.map(({ labelY }) => labelY), [21, 38, 55, 72, 90]);
  const clustered = layoutWaterProfileLabels([{ y: 50 }, { y: 50 }, { y: 50 }], { ...area, top: 0, bottom: 100 });
  assert.deepEqual(clustered.map(({ labelY }) => labelY), [33, 50, 67]);
  assert.deepEqual(layoutWaterProfileLabels([], area), []);
  assert.deepEqual(layoutWaterProfileLabels([{ y: 0 }], area), [{ y: 0, labelY: 20 }]);
});

test("uses the reported bank first and keeps the selected side when only sides are available", () => {
  assert.deepEqual(getCanalBank({ bankLevel: 0, leftBankLevel: -1, rightBankLevel: 2 }), { bank: 0, bankLabel: "ตลิ่ง" });
  assert.deepEqual(getCanalBank({ leftBankLevel: -1, rightBankLevel: 2 }), { bank: -1, bankLabel: "ตลิ่งซ้าย" });
  assert.deepEqual(getCanalBank({ rightBankLevel: 2 }), { bank: 2, bankLabel: "ตลิ่งขวา" });
  assert.deepEqual(getCanalBank(), { bank: null, bankLabel: "ตลิ่ง" });
});
