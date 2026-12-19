import assert from "node:assert/strict";
import test from "node:test";
import { buildDebugCard, encodeDebugSample } from "./debug-card.js";

const water = { unit: "m", verticalDatum: "MSL", dataStatus: "fresh", waterLevel: 1.2,
  bank: .8, bed: -1.2, warningLevel: .7, criticalLevel: .9 };
const river = { ...water, bank: 2.8, waterLevel: 2.92 };
const sample = encodeDebugSample({ water, river, rain: 8.5, streetDepthMm: 400 });

test("debug preview presents the displayed levels, uses fixed test labels and no private link", () => {
  const { flexMessage, logScenario } = buildDebugCard(sample, "https://example.org");
  assert.equal(logScenario, "overflow");
  assert.equal(flexMessage.contents.footer, undefined);
  assert.match(flexMessage.altText, /^\[ทดสอบจำลอง\] BimClub Debug/);
  assert.ok(flexMessage.contents.header.contents.some(({ text }) => text.includes("[ทดสอบจำลอง]")));
  for (const text of ["คลองบางบัว 1.20", "ล้นตลิ่ง 40 ซม.", "40.0 ซม.", "เจ้าพระยา 2.92", "ฝน 1 ชม. ใกล้ SPU 8.5"]) {
    assert.ok(flexMessage.altText.includes(text));
    assert.ok(JSON.stringify(flexMessage.contents.body).includes(text));
  }
  assert.ok(Buffer.byteLength(JSON.stringify(flexMessage.contents)) < 30 * 1024);
});

test("zero values survive encoding and stale, offline or incompatible readings stay absent", () => {
  for (const invalid of [{ online: false }, { unit: "cm" }, { verticalDatum: null }, { dataStatus: "stale" }]) {
    const card = buildDebugCard(encodeDebugSample({ water: { ...water, ...invalid },
      river: { ...river, ...invalid }, rain: 0, streetDepthMm: 0 }));
    assert.doesNotMatch(card.message, /คลองบางบัว|เจ้าพระยา/);
    assert.match(card.message, /0\.0 ซม\./);
    assert.match(card.message, /0\.0 มม\./);
  }
  const card = buildDebugCard(encodeDebugSample({ water: { ...water, waterLevel: 0, bank: 0 } }));
  assert.match(card.message, /คลองบางบัว 0\.00/);
  assert.match(card.message, /เสมอตลิ่ง/);
});

test("only bounded canonical numeric samples can produce a debug Flex card", () => {
  for (const malformed of [null, {}, "", encodeDebugSample({}), sample + ",",
    sample.replace("120", "123.4"), sample.replace("120", "030"), sample.replace("120", "301"),
    sample.replace("120", "https://example.org"), sample.replace("400", "-1"),
    sample.replace("400", "1001"), sample.replace("70,90", "90,70")]) {
    assert.equal(buildDebugCard(malformed), null);
  }
});

test("legacy samples use current thresholds and only falling 76–79 cm can hold critical", () => {
  const legacy = cm => [cm, 80, -120, "", 80, 100, 288, 280, 182, 0].join(",");
  assert.equal(buildDebugCard(legacy(70)).band, "warning");
  assert.equal(buildDebugCard(legacy(80)).band, "critical");
  assert.equal(buildDebugCard(legacy(79)).band, "warning");
  const held = buildDebugCard(legacy(79) + ",1");
  assert.equal(held.logScenario, "overflow");
  assert.equal(held.band, "critical");
  assert.match(held.flexMessage.altText, /คงสถานะวิกฤตจนกว่าน้ำจะลดถึง 0\.75/);
  assert.match(JSON.stringify(held.flexMessage.contents.header), /แจ้งเตือนสถานะวิกฤต/);
  for (const invalid of [legacy(75) + ",1", legacy(80) + ",1", legacy(79) + ",0", legacy(79) + ",1,1"]) {
    assert.equal(buildDebugCard(invalid), null);
  }
});
