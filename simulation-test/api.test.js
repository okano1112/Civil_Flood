import assert from "node:assert/strict";
import test from "node:test";
import { createSimulationTestApi } from "./api.js";

const api = createSimulationTestApi();
const route = "/api/simulation-test";

async function call(url, { method = "POST", headers = {} } = {}) {
  const result = {};
  await api({ url, method, headers }, {
    writeHead(status, responseHeaders) {
      result.status = status;
      result.headers = responseHeaders;
      return this;
    },
    end(payload) {
      result.body = JSON.parse(payload);
    },
  }, () => { result.next = true; });
  return result;
}

test("simulation workflow uses the real water classification and alert engine in order", async () => {
  const result = await call(route + "?scenario=all");
  assert.equal(result.status, 200);
  assert.equal(result.headers["Cache-Control"], "no-store");
  assert.equal(result.body.scenario, "all");
  const steps = result.body.steps;
  assert.deepEqual(steps.map((step) => step.id), ["normal", "warning", "overflow", "flood", "recovery"]);
  assert.deepEqual(steps.map((step) => step.waterStatus), ["normal", "warning", "critical", "critical", "normal"]);
  assert.ok(steps.every((step) => step.apiStatus === 200 && step.dataStatus === "fresh"));
  assert.deepEqual(steps.map((step) => step.overflowCm), [0, 0, 15, 25, 0]);
  assert.deepEqual(steps.map((step) => step.campusDepthCm), [0, 0, 0, 30, 0]);
  assert.deepEqual(steps.map((step) => step.flooded), [false, false, false, true, false]);
  assert.deepEqual(steps.map((step) => step.lineStatus), ["idle", "accepted", "accepted", "idle", "accepted"]);
  assert.deepEqual(steps.map((step) => step.lineEvent), [null, "warning", "critical", null, "recovery"]);
  assert.deepEqual(steps.map((step) => step.messages.length), [0, 1, 1, 0, 1]);
  assert.ok(steps.every((step) => step.warningLevel === 0.70 && step.criticalLevel === 0.80 && step.bankLevel === 0.80));
  assert.match(steps[1].messages[0], /เหตุผล: ระดับน้ำแตะเกณฑ์เฝ้าระวัง 0\.70 ม\.รทก\./);
  assert.match(steps[2].messages[0], /เหตุผล: ระดับน้ำสูงกว่าเกณฑ์วิกฤต 0\.80 ม\.รทก\. อยู่ 0\.15 ม\./);
});

test("daily report captures normal canal water and the Bangkok-date forecast in mock LINE", async () => {
  const result = await call(route + "?scenario=daily");
  assert.equal(result.status, 200);
  assert.equal(result.body.scenario, "daily");
  assert.equal(result.body.steps.length, 1);
  const [step] = result.body.steps;
  assert.equal(step.id, "daily");
  assert.equal(step.waterStatus, "normal");
  assert.equal(step.lineStatus, "accepted");
  assert.equal(step.lineEvent, "daily");
  assert.equal(step.messages.length, 1);
  assert.match(step.messages[0], /รายงาน[^\n]*ประจำวัน/);
  assert.match(step.messages[0], /ระดับน้ำ[^\n]*0\.50?\s*ม\./);
  assert.match(step.messages[0], /โอกาสฝนสูงสุดรายชั่วโมง 65%/);
  assert.match(step.messages[0], /4\.50?\s*มม\./);
  assert.deepEqual(await call(route + "?scenario=daily"), result);
});

test("recovery runs independently and returns only its recovery step", async () => {
  const first = await call(route + "?scenario=recovery");
  const again = await call(route + "?scenario=recovery");
  assert.deepEqual(first, again);
  assert.equal(first.body.steps.length, 1);
  const [step] = first.body.steps;
  assert.equal(step.id, "recovery");
  assert.equal(step.lineStatus, "accepted");
  assert.equal(step.lineEvent, "recovery");
  assert.equal(step.messages.length, 1);
});

test("API error returns the normalized HTTP 503 and does not attempt LINE", async () => {
  const result = await call(route + "?scenario=api-error");
  assert.equal(result.status, 200);
  const [step] = result.body.steps;
  assert.equal(step.apiStatus, 503);
  assert.equal(step.waterStatus, "unknown");
  assert.equal(step.dataStatus, "unavailable");
  assert.equal(step.waterLevel, null);
  assert.equal(step.overflowCm, null);
  assert.equal(step.flooded, null);
  assert.equal(step.lineStatus, "no-eligible-observation");
  assert.deepEqual(step.messages, []);
});

test("LINE error captures the failed attempt and reports pending retry", async () => {
  const result = await call(route + "?scenario=line-error");
  assert.equal(result.status, 200);
  const [step] = result.body.steps;
  assert.equal(step.apiStatus, 200);
  assert.equal(step.lineEvent, "warning");
  assert.equal(step.lineStatus, "retry");
  assert.equal(step.messages.length, 1);
});

test("simulation route rejects invalid requests and leaves neighboring routes alone", async () => {
  assert.deepEqual(await call(route + "/extra"), { next: true });
  assert.deepEqual(await call("/api/water-level/latest"), { next: true });
  const badMethod = await call(route + "?scenario=normal", { method: "GET" });
  assert.equal(badMethod.status, 405);
  assert.equal(badMethod.headers.Allow, "POST");
  assert.equal(badMethod.headers["Cache-Control"], "no-store");

  for (const query of ["", "?scenario=unknown", "?scenario=normal&scenario=flood", "?scenario=normal&stage=25"]) {
    assert.equal((await call(route + query)).status, 400);
  }
  for (const headers of [{ "content-length": "1" }, { "transfer-encoding": "chunked" }]) {
    assert.equal((await call(route + "?scenario=normal", { headers })).status, 400);
  }
});
