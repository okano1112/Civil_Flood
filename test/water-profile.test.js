import assert from "node:assert/strict";
import test from "node:test";
import { buildWaterProfile } from "../src/lib/waterProfile.js";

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
