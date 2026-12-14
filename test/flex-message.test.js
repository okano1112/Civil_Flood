import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { buildLineFlex } from "../server/alerts/flex-message.js";

const alert = {
  message: "BimClub · คลองบางบัว\nระดับน้ำ 0.90 ม.รทก.\nที่มา: ข้อมูลตรวจวัดที่ BimClub ใช้ประเมิน",
  kind: "warning", waterLevel: 0.9, warningLevel: 0.8, criticalLevel: 1, verticalDatum: "MSL",
};
const report = { ...alert, kind: "daily" };

function markerOf(card) {
  const gauge = card.contents.body.contents.find(({ type }) => type === "box");
  return gauge?.contents[1].contents.find(({ position }) => position === "absolute")?.offsetStart;
}

test("Flex preserves report text and positions the gauge relative to the supplied thresholds", () => {
  const card = buildLineFlex(report);
  assert.equal(card.type, "flex");
  assert.equal(card.contents.type, "bubble");
  assert.equal(card.contents.header.contents[0].text, "BimClub · คลองบางบัว");
  assert.match(card.altText, /0\.90 ม\.รทก\./);
  assert.ok(card.contents.body.contents.some(({ text }) => text === alert.message));
  assert.equal(markerOf(card), "50%");
  assert.equal(markerOf(buildLineFlex({ ...report, waterLevel: 1.15 })), "92%");
  assert.equal(markerOf(buildLineFlex({ ...report, waterLevel: 0, warningLevel: -0.1, criticalLevel: 0.1 })), "50%");
  assert.equal(markerOf(buildLineFlex({ ...report, waterLevel: 0 })), "2%");
  assert.equal(markerOf(buildLineFlex({ ...report, waterLevel: 4 })), "97%");
  assert.ok(Buffer.byteLength(JSON.stringify(card.contents)) < 30_000);
});

test("Flex omits the gauge if the measurement or either comparable threshold is missing", () => {
  for (const values of [{ waterLevel: null }, { warningLevel: undefined }, { criticalLevel: 0.8 }, { criticalLevel: 0.4 }]) {
    const card = buildLineFlex({ ...report, ...values });
    assert.equal(markerOf(card), undefined);
    assert.deepEqual(card.contents.body.contents.map(({ type }) => type), ["text"]);
  }
});

test("Flex level cards have an inline canal section without hosting and only add links with an HTTPS origin", () => {
  const simulation = buildLineFlex({ ...alert, simulation: true, publicBaseUrl: "https://flood.example.org/" });
  assert.match(simulation.altText, /^\[ทดสอบจำลอง\]/);
  assert.equal(simulation.contents.header.contents[0].text, "BimClub");
  assert.ok(simulation.contents.header.contents.some(({ text }) => text === "[ทดสอบจำลอง]"));
  assert.equal(simulation.contents.hero.type, "box");
  assert.ok(cardText(simulation.contents.hero).includes("หน้าตัดคลองบางบัว"));
  assert.match(simulation.contents.body.contents.at(-1).text, /รูปทรงคลองเป็นภาพประกอบ/);
  assert.equal(simulation.contents.footer.contents[0].action.uri, "https://flood.example.org/simulation");
  const labeled = buildLineFlex({ ...alert, simulation: true, message: "[ทดสอบจำลอง] ระดับน้ำวิกฤต" });
  assert.equal(labeled.altText, "[ทดสอบจำลอง] ระดับน้ำวิกฤต");
  assert.deepEqual(labeled.contents.hero, simulation.contents.hero);
  assert.equal(labeled.contents.footer, undefined);
  const live = buildLineFlex({ ...alert, publicBaseUrl: "https://flood.example.org" });
  const button = live.contents.footer.contents[0];
  assert.equal(button.style, "primary");
  assert.deepEqual(button.action, { type: "uri", label: "เปิด Live Dashboard", uri: "https://flood.example.org/water" });
  assert.deepEqual(live.contents.hero, simulation.contents.hero);
  assert.equal(buildLineFlex({ ...report, publicBaseUrl: "https://flood.example.org" }).contents.hero.animated, true);
  for (const publicBaseUrl of [undefined, "http://flood.example.org", "https://user:pass@flood.example.org", "bad url"]) {
    const { contents } = buildLineFlex({ ...alert, publicBaseUrl });
    assert.deepEqual(contents.hero, live.contents.hero);
    assert.equal(contents.footer, undefined);
  }
});

test("the canal panorama uses the dashboard origin and needs a valid bank and bed", async () => {
  const publicBaseUrl = "https://flood.example.org/ignored/path";
  const alertContext = { bankLevel: 0.8, bedLevel: -1.6 };
  const sceneOf = ({ contents }) => contents.hero.contents.find((node) => node.contents?.[0]?.type === "image");
  const card = buildLineFlex({ ...alert, publicBaseUrl, alertContext });
  const [image, sign] = sceneOf(card).contents;
  assert.equal(sign.position, "absolute");
  assert.equal(sign.contents[0].url, "https://flood.example.org/spu-logo.png");
  assert.equal(sign.contents[0].aspectMode, "fit");
  const logo = await readFile(new URL("../public/spu-logo.png", import.meta.url));
  const [w, h] = sign.contents[0].aspectRatio.split(":").map(Number);
  assert.equal(logo.readUInt32BE(16) * h, logo.readUInt32BE(20) * w);
  assert.equal(image.url, "https://flood.example.org/line/bang-bua.jpg");
  assert.equal(image.aspectRatio, "3:1");
  const jpg = await readFile(new URL(`../public${new URL(image.url).pathname}`, import.meta.url));
  assert.equal(jpg.subarray(0, 3).toString("hex"), "ffd8ff");
  assert.ok(jpg.length < 1_000_000);
  assert.deepEqual(sceneOf(buildLineFlex({ ...report, publicBaseUrl, alertContext })), sceneOf(card));
  for (const invalid of [undefined, "http://flood.example.org", "https://name:pass@flood.example.org"]) {
    const offline = buildLineFlex({ ...alert, publicBaseUrl: invalid, alertContext });
    assert.equal(sceneOf(offline), undefined);
    assert.deepEqual(cardText(offline.contents.hero), cardText(card.contents.hero));
  }
  for (const bedLevel of [null, 0.8, 1]) {
    const partial = buildLineFlex({ ...alert, publicBaseUrl, alertContext: { ...alertContext, bedLevel } });
    assert.equal(sceneOf(partial), undefined);
    assert.ok(cardText(partial.contents.hero).includes("ระดับน้ำ"));
  }
});

test("water moves past the bank while equal heights share a label and the bed remains fixed", () => {
  const alertContext = { bankLevel: 0.8, bedLevel: -1.6 };
  const heights = [0.17, 0.8, 1.15].map((waterLevel) => {
    const { contents } = buildLineFlex({ ...alert, alertContext, waterLevel, publicBaseUrl: "https://flood.example.org" });
    const { hero } = contents;
    const names = cardText(hero);
    assert.ok(names.includes(waterLevel === 0.8 ? "ระดับน้ำ · ตลิ่ง · เฝ้าระวัง" : "ตลิ่ง · เฝ้าระวัง"));
    const surface = hero.contents.find((part) => part.offsetStart === "0%" && part.backgroundColor === "#85F4FF");
    const bed = hero.contents.find((part) => part.offsetStart === "0%" && part.backgroundColor === "#DAD9C8");
    assert.ok(Buffer.byteLength(JSON.stringify(contents)) < 30_000);
    return { water: parseInt(surface.offsetBottom, 10), bed: bed.offsetBottom };
  });
  assert.ok(heights[0].water < heights[1].water && heights[1].water < heights[2].water);
  assert.equal(new Set(heights.map(({ bed }) => bed)).size, 1);
});

test("a daily report without a full cross section falls back to the animated PNG within LINE image bounds", async () => {
  const card = buildLineFlex({ ...report, publicBaseUrl: "https://flood.example.org" });
  const { url, aspectRatio } = card.contents.hero;
  const png = await readFile(new URL(`../public${new URL(url).pathname}`, import.meta.url));
  assert.equal(png.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
  const width = png.readUInt32BE(16);
  const height = png.readUInt32BE(20);
  assert.ok(width > 0 && width <= 1024 && height > 0 && height <= 1024);
  assert.ok(png.length <= 1_000_000);
  const [ratioWidth, ratioHeight] = aspectRatio.split(":").map(Number);
  assert.equal(width * ratioHeight, height * ratioWidth);
});

function cardText(node) {
  if (node.type === "text") return [node.text];
  return node.contents?.flatMap(cardText) ?? [];
}

test("the canal section labels shared heights and omits missing station measurements", () => {
  const alertContext = { leftBankLevel: 1, rightBankLevel: 2, bedLevel: -1.2 };
  const card = buildLineFlex({ ...alert, alertContext });
  assert.deepEqual(cardText(card.contents.hero), [
    "หน้าตัดคลองบางบัว", "ม.รทก.", "ตลิ่งซ้าย · วิกฤต", "1.00", "ระดับน้ำ", "0.90", "เฝ้าระวัง", "0.80", "ท้องคลอง", "-1.20",
  ]);
  const missing = buildLineFlex({ ...alert, waterLevel: 0, warningLevel: null, criticalLevel: null });
  assert.deepEqual(cardText(missing.contents.hero), ["หน้าตัดคลองบางบัว", "ม.รทก.", "ระดับน้ำ", "0.00"]);
  const unavailable = buildLineFlex({ ...alert, waterLevel: null });
  assert.equal(unavailable.contents.hero, undefined);
});

test("level cards show the measured datum, status and the actual distance to critical", () => {
  for (const [kind, level, badge, label, distance] of [
    ["warning", 0.9, "เฝ้าระวัง", "ต่ำกว่าเกณฑ์วิกฤต", "0.10 ม."],
    ["critical", 1.15, "วิกฤต", "สูงกว่าเกณฑ์วิกฤต", "0.15 ม."],
    ["critical", 0.999, "วิกฤต", "ต่ำกว่าเกณฑ์วิกฤต", "<0.01 ม."],
    ["critical", 1, "วิกฤต", "แตะเกณฑ์วิกฤต", "0.00 ม."],
    ["recovery", 0, "น้ำลด", "ต่ำกว่าเกณฑ์วิกฤต", "1.00 ม."],
  ]) {
    const { contents } = buildLineFlex({ ...alert, kind, waterLevel: level });
    const texts = cardText(contents.body);
    assert.ok(texts.includes(`${level.toFixed(2)} ม.รทก.`));
    assert.ok(texts.includes(badge));
    assert.ok(texts.includes("1.00 ม.รทก."));
    assert.ok(texts.includes(label));
    assert.ok(texts.includes(distance));
    assert.ok(Buffer.byteLength(JSON.stringify(contents)) < 30_000);
  }
  const { contents } = buildLineFlex({ ...alert, criticalLevel: null });
  const texts = cardText(contents.body);
  assert.ok(texts.includes("0.90 ม.รทก."));
  assert.ok(!texts.includes("เกณฑ์วิกฤต"));
});

test("a direct public canal image URL works independently of the optional website button", () => {
  const simulationImageUrl = "https://images.example.org/flood/canal-cross-section.png";
  const card = buildLineFlex({ ...alert, simulation: true, simulationImageUrl });
  assert.equal(card.contents.hero.url, simulationImageUrl);
  assert.equal(card.contents.footer, undefined);
  for (const url of ["http://localhost:5173/line/canal-cross-section.png", "https://user:pass@images.example.org/canal.png", "https://images.example.org/canal.png?token=secret"]) {
    assert.equal(buildLineFlex({ ...alert, simulation: true, simulationImageUrl: url }).contents.hero.type, "box");
  }
});
