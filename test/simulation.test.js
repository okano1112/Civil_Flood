import assert from "node:assert/strict";
import test from "node:test";
import { BANK_CM, STAGE_RANGE, scenarioAt } from "../src/simulation/model.js";

test("เริ่มท่วมเมื่อระดับสมมติสูงกว่าขอบคลองเท่านั้น", () => {
  assert.equal(scenarioAt(STAGE_RANGE.initial).overflow, false);
  assert.deepEqual(scenarioAt(BANK_CM), {
    label: "น้ำเสมอขอบคลอง", tone: "neutral", deltaCm: 0, overflow: false,
  });
  assert.equal(scenarioAt(BANK_CM + 1).overflow, true);
  assert.equal(scenarioAt(15).deltaCm, 15);
});
