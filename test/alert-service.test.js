import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { createAlertCheckApi } from "../server/alerts/check-api.js";
import { createAlertService } from "../server/alerts/service.js";
import { createAlertState, createFileAlertStore } from "../server/alerts/store.js";
import { WARNING_CM } from "../src/lib/bangBua.js";

const base = Date.parse("2026-06-15T00:00:00Z");
const liveEnv = {
  ALERTS_ENABLED: "true",
  ALERT_DRY_RUN: "false",
  LINE_CHANNEL_ACCESS_TOKEN: "mock-token",
  LINE_TARGET_ID: "U" + "a".repeat(32),
  LINE_ALERT_API_KEY: "mock-key",
};

function memoryStore() {
  let current = createAlertState();
  return {
    async load() { return structuredClone(current); },
    async save(state) { current = structuredClone(state); },
  };
}

function fixture({ env = {}, store = memoryStore(), requestLine, getForecast, startAt = base } = {}) {
  let now = startAt;
  let water;
  const logs = [];
  const calls = [];
  const options = {
    env: { ...liveEnv, ...env }, store, now: () => now, getWater: () => water, log: (entry) => logs.push(entry),
    getForecast,
    requestLine: async (url, options) => {
      calls.push({ url, options });
      return requestLine ? requestLine(url, options, calls.length) : new Response(null, { status: 200 });
    },
  };
  return {
    options, calls, logs, store, service: createAlertService(options),
    advance(ms) { now += ms; },
    water(level, overrides = {}) {
      water = {
        stationId: "22", source: "popnix", dataStatus: "fresh", unit: "m", verticalDatum: "MSL",
        measuredAt: new Date(now).toISOString(),
        waterLevel: level, warningLevel: 0, criticalLevel: 1, ...overrides,
      };
    },
  };
}

test("แจ้งเตือนเมื่อข้ามเกณฑ์ ใช้ hysteresis และไม่ส่งซ้ำเมื่อค้างที่ระดับเดิม", async () => {
  const f = fixture({ env: { ALERT_RECOVERY_ENABLED: "true" } });
  f.water(-0.5);
  assert.equal((await f.service.check()).status, "idle");
  f.advance(60_000);
  f.water(0);
  assert.equal((await f.service.check()).event, "warning");
  const warning = JSON.parse(f.calls[0].options.body).messages[0].text;
  assert.match(warning, /^BimClub · คลองบางบัว\nค่าที่วัดถึงเกณฑ์เตือนของ BimClub/);
  assert.match(warning, /ระดับน้ำ 0\.00 ม\.รทก\./);
  assert.match(warning, /เหตุผล: ระดับน้ำแตะเกณฑ์เฝ้าระวัง 0\.00 ม\.รทก\./);
  assert.match(warning, /POPNIX Flood · https:\/\/flood\.pop\.in\.th\//);
  assert.equal((await f.service.check()).status, "idle");
  f.advance(60_000);
  f.water(1.1, { source: "bma" });
  assert.equal((await f.service.check()).event, "critical");
  const critical = JSON.parse(f.calls[1].options.body).messages[0].text;
  assert.match(critical, /เกณฑ์วิกฤต 1\.00 ม\.รทก\. อยู่ 0\.10 ม\./);
  assert.match(critical, /สำนักการระบายน้ำ กรุงเทพมหานคร/);
  f.advance(60_000);
  f.water(0.99);
  assert.deepEqual(await f.service.check(), { status: "idle", band: "critical" });
  f.advance(60_000);
  f.water(-0.01);
  assert.deepEqual(await f.service.check(), { status: "idle", band: "warning" });
  f.advance(60_000);
  f.water(-0.5);
  assert.equal((await f.service.check()).event, "recovery");
  const recovery = JSON.parse(f.calls[2].options.body).messages[0].text;
  assert.match(recovery, /ลดต่ำกว่าเกณฑ์เฝ้าระวัง 0\.00 ม\.รทก\. อยู่ 0\.50 ม\./);
  f.advance(60_000);
  f.water(0.05);
  assert.equal((await f.service.check()).status, "cooldown");
  assert.deepEqual(f.logs.map(({ kind }) => kind), ["warning", "critical", "recovery"]);
  assert.equal(f.calls.length, 3);
});

test("Bang Bua retains the critical band through restarts and does not alert on the downward transition", async () => {
  const f = fixture({ env: { ALERT_COOLDOWN_SECONDS: "0" } });
  for (const [level, band, event] of [
    [WARNING_CM / 100, "warning", "warning"], [0.80, "critical", "critical"],
    [0.76, "critical"], [0.75, "warning"], [0.78, "warning"], [0.80, "critical", "critical"],
  ]) {
    f.water(level, { warningLevel: WARNING_CM / 100, criticalLevel: 0.80 });
    const result = await createAlertService(f.options).check();
    assert.equal(result.band, band);
    assert.equal(result.event, event);
    f.advance(60_000);
  }
  assert.equal(f.calls.length, 3);
});

test("ข้อมูลเก่า อนาคต หรือเกณฑ์หาย ไม่เปลี่ยนสถานะเป็นปกติและไม่ส่งข้อความซ้ำ", async () => {
  const f = fixture({ env: { ALERT_RECOVERY_ENABLED: "true" } });
  f.water(1.1);
  assert.equal((await f.service.check()).status, "accepted");
  for (const overrides of [
    { measuredAt: new Date(base - 1_200_001).toISOString() },
    { dataStatus: "stale" },
    { dataStatus: "unavailable", waterLevel: null },
    { measuredAt: new Date(base + 600_000).toISOString() },
    { warningLevel: null, criticalLevel: null },
    { verticalDatum: null },
  ]) {
    f.advance(60_000);
    f.water(-2, overrides);
    assert.equal((await f.service.check()).band, "critical");
  }
  assert.equal(f.calls.length, 1);
});

test("แจ้งเตือนอัตโนมัติแบบ Broadcast ส่ง Flex ได้โดยไม่ตั้งผู้รับ และใช้คีย์เดิมเมื่อ retry", async () => {
  const f = fixture({
    env: { LINE_DELIVERY_MODE: "broadcast", LINE_TARGET_ID: "", LINE_ALERT_API_KEY: "", LINE_MESSAGE_FORMAT: "flex" },
    requestLine: (_url, _options, attempt) => new Response(null, { status: attempt === 1 ? 502 : 200 }),
  });
  f.water(0.5);
  assert.equal((await f.service.check()).status, "retry");
  f.advance(300_000);
  assert.equal((await createAlertService(f.options).check()).status, "accepted");
  assert.equal(f.calls.length, 2);
  const [first, retry] = f.calls;
  assert.equal(first.url, "https://api.line.me/v2/bot/message/broadcast");
  assert.equal(retry.url, first.url);
  assert.equal(first.options.headers.Authorization, "Bearer mock-token");
  assert.equal(retry.options.headers["X-Line-Retry-Key"], first.options.headers["X-Line-Retry-Key"]);
  assert.equal(retry.options.body, first.options.body);
  const body = JSON.parse(first.options.body);
  assert.deepEqual(Object.keys(body), ["messages"]);
  assert.equal(body.messages[0].type, "flex");
});

test("เมื่อเปลี่ยนเป็น Broadcast ระบบจะไม่ส่งซ้ำเหตุ Push เดิมไปยังผู้รับชุดใหม่", async () => {
  const f = fixture({ requestLine: () => new Response(null, { status: 502 }) });
  f.water(0.5);
  assert.equal((await f.service.check()).status, "retry");
  const state = await f.store.load();
  delete state.pending.water.delivery;
  await f.store.save(state);
  f.advance(300_000);
  const broadcast = createAlertService({ ...f.options, env: { ...f.options.env, LINE_DELIVERY_MODE: "broadcast" } });
  assert.equal((await broadcast.check()).status, "failed");
  assert.equal(f.calls.length, 1);
  assert.equal(f.logs.at(-1).reason, "delivery-mode-changed");
});

test("แจ้งเหตุข้อมูลขาดช่วงแยกจากเกณฑ์ระดับน้ำและแจ้งเพียงครั้งเดียวต่อเหตุ", async () => {
  const f = fixture({ env: { ALERT_OUTAGE_ENABLED: "true", ALERT_OUTAGE_SECONDS: "60" } });
  assert.equal((await f.service.check()).status, "no-eligible-observation");
  f.advance(60_000);
  assert.equal((await f.service.check()).event, "outage");
  assert.equal((await f.service.check()).status, "no-eligible-observation");
  f.advance(60_000);
  f.water(-0.5);
  assert.equal((await f.service.check()).status, "idle");
  assert.equal((await f.store.load()).outageSince, null);
  assert.equal(f.calls.length, 1);
});

test("live และ dry run แยกไฟล์สถานะ และโหมด dry run ไม่เรียก LINE", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "flood-alert-state-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const path = join(dir, "alert.json");
  const env = { ALERT_STATE_PATH: path, ALERT_DRY_RUN: "true" };
  const f = fixture({ env, store: createFileAlertStore(path, { dryRun: true }), requestLine: () => assert.fail() });
  f.water(1.5);
  assert.deepEqual(await f.service.check(), { status: "dry-run", band: "critical", event: "critical" });
  assert.equal(f.calls.length, 0);
  assert.equal(JSON.parse(await readFile(`${path}.dry-run`, "utf8")).band, "critical");
  assert.equal((await stat(`${path}.dry-run`)).mode & 0o777, 0o600);
  assert.equal((await createFileAlertStore(path).load()).band, "normal");
  assert.equal((await createAlertService(f.options).check()).status, "idle");
});

test("รอ Retry-After และใช้คีย์เดิมหลังสร้าง service ใหม่", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "flood-alert-retry-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const path = join(dir, "alert.json");
  const f = fixture({
    env: { ALERT_MAX_MESSAGES_PER_DAY: "1" }, store: createFileAlertStore(path),
    requestLine: (_url, _options, attempt) => attempt === 1
      ? new Response(null, { status: 429, headers: { "Retry-After": "180" } })
      : new Response(null, { status: 409, headers: { "X-Line-Accepted-Request-Id": "previous" } }),
  });
  f.water(0.1);
  assert.equal((await f.service.check()).status, "retry");
  const restarted = createAlertService({ ...f.options, store: createFileAlertStore(path) });
  f.advance(179_000);
  assert.equal((await restarted.check()).status, "backoff");
  f.advance(1_000);
  f.water(0.2, { source: "bma" });
  assert.equal((await restarted.check()).status, "accepted");
  assert.equal(f.calls.length, 2);
  assert.equal(f.calls[0].options.headers["X-Line-Retry-Key"], f.calls[1].options.headers["X-Line-Retry-Key"]);
  assert.equal(f.calls[0].options.body, f.calls[1].options.body);
  f.advance(60_000);
  f.water(1.1);
  assert.equal((await restarted.check()).status, "quota");
  assert.equal(f.calls.length, 2);
});

test("หยุด retry ตามจำนวนครั้งที่กำหนดและป้องกันรอบตรวจที่ซ้อนกัน", async () => {
  let release;
  const firstSend = new Promise((resolve) => { release = resolve; });
  const f = fixture({ requestLine: async (_url, _options, attempt) => {
    if (attempt === 1) await firstSend;
    return new Response(null, { status: 500 });
  } });
  f.water(0.2);
  const checking = f.service.check();
  assert.deepEqual(await f.service.check(), { status: "busy" });
  release();
  assert.equal((await checking).status, "retry");
  for (const status of ["retry", "failed", "idle"]) {
    f.advance(120_000);
    f.water(0.2);
    assert.equal((await f.service.check()).status, status);
  }
  assert.equal(f.calls.length, 3);
});

test("หยุดส่งเมื่อ LINE แจ้งว่าโควตรายเดือนหมด", async () => {
  const f = fixture({ requestLine: async () => Response.json({
    message: "You have reached your monthly limit.",
  }, { status: 429 }) });
  f.water(0.2);
  assert.equal((await f.service.check()).status, "failed");
  assert.equal(f.logs[0].reason, "line-monthly-quota");
  assert.equal((await f.store.load()).blockedUntil, Date.parse("2026-06-30T17:00:00Z"));
  f.advance(120_000);
  f.water(1.1);
  assert.equal((await f.service.check()).status, "backoff");
  assert.equal(f.calls.length, 1);
});

test("เหตุแจ้งเตือนเดิมที่เคยลองส่งแล้วใช้ข้อความเดิมแม้มีเหตุผลแบบใหม่", async () => {
  const store = memoryStore();
  const state = await store.load();
  state.band = "warning";
  state.lastMeasuredAt = base;
  state.pending.water = {
    kind: "warning", key: "12345678-1234-1234-1234-123456789012", createdAt: base, availableAt: base,
    attempts: 1, measuredAt: base, waterLevel: 0.2, source: "popnix",
  };
  await store.save(state);

  const f = fixture({ env: { LINE_MESSAGE_FORMAT: "flex" }, store, startAt: base + 60_000 });
  f.water(0.3);
  assert.equal((await f.service.check()).status, "accepted");
  const { body, headers } = f.calls[0].options;
  const measuredAt = new Intl.DateTimeFormat("th-TH", {
    timeZone: "Asia/Bangkok", dateStyle: "medium", timeStyle: "short",
  }).format(base);
  assert.equal(headers["X-Line-Retry-Key"], state.pending.water.key);
  assert.equal(JSON.parse(body).messages[0].text,
    `Flood SPU · คลองบางบัว\nระดับน้ำถึงเกณฑ์เตือนภัย\nระดับน้ำ 0.2 ม.\nวัดเมื่อ ${measuredAt} น. (เวลาไทย)`);
});

const dailyEnv = { ALERT_DAILY_REPORT_ENABLED: "true" };

test("รายงานเรียก forecast ตามวันที่กรุงเทพฯเมื่อถึงเวลาที่ตั้งไว้เพียงครั้งเดียวต่อวัน", async () => {
  const dates = [];
  const getForecast = async (date) => {
    dates.push(date);
    return { date, probabilityPercent: 65, precipitationMm: 4.5 };
  };
  const disabled = fixture({ getForecast });
  disabled.water(-0.5);
  assert.equal((await disabled.service.check()).status, "idle");
  const f = fixture({ env: { ...dailyEnv, ALERT_DAILY_REPORT_TIME: "08:30" }, getForecast, startAt: base + 89 * 60_000 });
  f.water(-0.5);
  assert.equal((await f.service.check()).status, "idle");
  assert.deepEqual(dates, []);

  f.advance(60_000);
  f.water(-0.5);
  assert.deepEqual(await f.service.check(), { status: "accepted", band: "normal", event: "daily" });
  assert.deepEqual(dates, ["2026-06-15"]);
  assert.match(JSON.parse(f.calls[0].options.body).messages[0].text, /65\s*%/);
  assert.equal((await createAlertService(f.options).check()).status, "idle");
  assert.equal(f.calls.length, 1);

  f.advance(24 * 60 * 60_000);
  f.water(-0.5);
  assert.equal((await f.service.check()).event, "daily");
  assert.deepEqual(dates, ["2026-06-15", "2026-06-16"]);
});

test("รายงานรอหลังตรวจ warning หรือ outage และยังส่งได้เมื่อ forecast ล้มเหลว", async () => {
  let forecastCalls = 0;
  const getForecast = async () => {
    forecastCalls += 1;
    throw new Error("mock forecast unavailable");
  };
  const warning = fixture({ env: dailyEnv, getForecast });
  warning.water(0.2);
  assert.equal((await warning.service.check()).event, "warning");
  assert.equal(forecastCalls, 0);
  assert.deepEqual(await warning.service.check(), { status: "accepted", band: "warning", event: "daily" });
  assert.equal(forecastCalls, 1);

  const outage = fixture({
    env: { ...dailyEnv, ALERT_OUTAGE_ENABLED: "true", ALERT_OUTAGE_SECONDS: "60" }, getForecast, startAt: base - 60_000,
  });
  assert.equal((await outage.service.check()).status, "no-eligible-observation");
  outage.advance(60_000);
  assert.equal((await outage.service.check()).event, "outage");
  assert.equal(forecastCalls, 1);
  assert.deepEqual(await outage.service.check(), { status: "accepted", band: "normal", event: "daily" });
  assert.equal(forecastCalls, 2);
});

test("รายงานเก็บวัน ข้อความ และคีย์ไว้หลัง restart และอ่านไฟล์สถานะรุ่นเดิมได้", async (t) => {
  const folder = await mkdtemp(join(tmpdir(), "flood-daily-state-"));
  t.after(() => rm(folder, { recursive: true, force: true }));
  const path = join(folder, "alert.json");
  const oldState = createAlertState();
  delete oldState.dailyReportDate;
  delete oldState.pending.daily;
  await writeFile(path, JSON.stringify(oldState));
  let forecasts = 0;
  const f = fixture({
    env: dailyEnv, store: createFileAlertStore(path),
    getForecast: async () => { forecasts += 1; return null; },
    requestLine: (_url, _options, attempt) => attempt === 1
      ? new Response(null, { status: 429, headers: { "Retry-After": "120" } })
      : new Response(null, { status: 409, headers: { "X-Line-Accepted-Request-Id": "previous" } }),
  });
  f.water(-0.5);
  assert.deepEqual(await f.service.check(), { status: "retry", band: "normal", event: "daily" });
  const saved = JSON.parse(await readFile(path, "utf8"));
  assert.equal(saved.dailyReportDate, "2026-06-15");
  assert.equal(saved.pending.daily.key, f.calls[0].options.headers["X-Line-Retry-Key"]);
  assert.equal(saved.pending.daily.message, JSON.parse(f.calls[0].options.body).messages[0].text);

  const restarted = createAlertService({ ...f.options, store: createFileAlertStore(path) });
  f.advance(119_000);
  assert.equal((await restarted.check()).status, "backoff");
  f.advance(1_000);
  assert.equal((await restarted.check()).status, "accepted");
  assert.equal((await restarted.check()).status, "idle");
  assert.equal(forecasts, 1);
  assert.equal(f.calls[0].options.headers["X-Line-Retry-Key"], f.calls[1].options.headers["X-Line-Retry-Key"]);
  assert.equal(f.calls[0].options.body, f.calls[1].options.body);
});

test("รายงานที่ค้างหมดอายุเมื่อข้ามเที่ยงคืน และวันใหม่ใช้คีย์ใหม่", async () => {
  const f = fixture({
    env: { ...dailyEnv, ALERT_DAILY_REPORT_TIME: "23:59" }, startAt: Date.parse("2026-06-15T16:59:00Z"),
    requestLine: (_url, _options, attempt) => new Response(null, { status: attempt === 1 ? 500 : 200 }),
  });
  f.water(-0.5);
  assert.equal((await f.service.check()).status, "retry");
  f.advance(60_000);
  f.water(-0.5);
  assert.equal((await f.service.check()).status, "idle");
  assert.equal(f.calls.length, 1);
  assert.equal((await f.store.load()).pending.daily, null);
  assert.equal(f.logs.at(-1).reason, "expired");

  f.advance(23 * 60 * 60_000 + 59 * 60_000);
  f.water(-0.5);
  assert.equal((await f.service.check()).status, "accepted");
  assert.notEqual(f.calls[0].options.headers["X-Line-Retry-Key"], f.calls[1].options.headers["X-Line-Retry-Key"]);
});

test("งดส่งรายงานเมื่อการเตรียมข้อความกินเวลาข้ามวัน", async () => {
  const f = fixture({
    env: { ...dailyEnv, ALERT_DAILY_REPORT_TIME: "23:59" }, startAt: Date.parse("2026-06-15T16:59:59Z"),
    getForecast: async () => { f.advance(1_000); return null; },
  });
  f.water(-0.5);
  assert.deepEqual(await f.service.check(), { status: "failed", band: "normal", event: "daily" });
  assert.equal(f.calls.length, 0);
  assert.equal((await f.store.load()).pending.daily, null);
});

test("รายงานระบุข้อมูลเก่าเมื่อเวลารอ forecast ทำให้ค่าระดับน้ำหมดความสด", async () => {
  const f = fixture({
    env: dailyEnv, getForecast: async () => { f.advance(1_001); return null; },
  });
  f.water(-0.5, { waterStatus: "normal", freshUntil: new Date(base + 1_000).toISOString() });
  assert.equal((await f.service.check()).status, "accepted");
  const text = JSON.parse(f.calls[0].options.body).messages[0].text;
  assert.match(text, /ระดับน้ำครั้งล่าสุดที่มี \(ข้อมูลเก่า\)/);
  assert.match(text, /ยังประเมินไม่ได้/);
});

test("รายงานใช้โควตาร่วมกับ warning และไม่เรียก forecast เมื่อโควตาเต็ม", async () => {
  let forecastCalls = 0;
  const f = fixture({
    env: { ...dailyEnv, ALERT_MAX_MESSAGES_PER_DAY: "1" },
    getForecast: () => { forecastCalls += 1; return null; },
  });
  f.water(0.2);
  assert.equal((await f.service.check()).event, "warning");
  assert.deepEqual(await f.service.check(), { status: "quota", band: "warning", event: "daily" });
  assert.equal(f.calls.length, 1);
  assert.equal(forecastCalls, 0);
});

test("รายงานที่ LINE ปฏิเสธแบบถาวรจะไม่เริ่มเหตุใหม่ในวันเดียวกัน", async () => {
  const f = fixture({ env: dailyEnv, requestLine: () => new Response(null, { status: 400 }) });
  f.water(-0.5);
  assert.equal((await f.service.check()).status, "failed");
  assert.equal((await f.service.check()).status, "idle");
  assert.equal(f.calls.length, 1);
});

test("สถานะ Flex เก็บการ์ดเดิมข้าม restart แม้เปลี่ยน URL รูปและรูปแบบข้อความ", async (t) => {
  const folder = await mkdtemp(join(tmpdir(), "flood-flex-state-"));
  t.after(() => rm(folder, { recursive: true, force: true }));
  const path = join(folder, "alert.json");
  const f = fixture({
    env: { LINE_MESSAGE_FORMAT: "flex", LINE_PUBLIC_BASE_URL: "https://flood.example.org" },
    store: createFileAlertStore(path),
    requestLine: (_url, _options, attempt) => new Response(null, { status: attempt === 1 ? 500 : 200 }),
  });
  f.water(0.25, { bankLevel: 0.8, bedLevel: -1.35 });
  assert.deepEqual(await f.service.check(), { status: "retry", band: "warning", event: "warning" });
  const [message] = JSON.parse(f.calls[0].options.body).messages;
  assert.equal(message.type, "flex");
  assert.match(message.altText, /ระดับน้ำ 0\.25 ม\.รทก\./);
  assert.match(message.altText, /POPNIX Flood/);
  assert.ok(message.contents.body.contents.some(({ type }) => type === "box"));
  assert.match(JSON.stringify(message.contents.body), /วัดเมื่อ.*POPNIX Flood/);
  assert.equal(message.contents.hero.type, "box");
  assert.match(JSON.stringify(message.contents.hero), /หน้าตัดคลองบางบัว.*ตลิ่ง.*0\.80.*ท้องคลอง.*-1\.35/);
  assert.deepEqual(JSON.parse(await readFile(path, "utf8")).pending.water.message, message);

  const restarted = createAlertService({
    ...f.options,
    env: { ...f.options.env, LINE_MESSAGE_FORMAT: "text", LINE_PUBLIC_BASE_URL: "https://new.example.org" },
    store: createFileAlertStore(path),
  });
  f.advance(60_000);
  f.water(0.35);
  assert.equal((await restarted.check()).status, "accepted");
  assert.equal(f.calls[0].options.body, f.calls[1].options.body);
  assert.equal(f.calls[0].options.headers["X-Line-Retry-Key"], f.calls[1].options.headers["X-Line-Retry-Key"]);
});

test("รายงานประจำวันแบบ Flex แสดงสเกลเฉพาะค่าที่สดและมี datum ที่ใช้ได้", async () => {
  for (const [overrides, expectedGauge] of [
    [{}, true],
    [{ freshUntil: new Date(base - 1).toISOString() }, false],
    [{ verticalDatum: null }, false],
  ]) {
    const f = fixture({
      env: { ...dailyEnv, LINE_MESSAGE_FORMAT: "flex" },
      getForecast: async (date) => ({ date, probabilityPercent: 65, precipitationMm: 4.5 }),
    });
    f.water(-0.25, overrides);
    assert.equal((await f.service.check()).event, "daily");
    const [message] = JSON.parse(f.calls[0].options.body).messages;
    assert.equal(message.type, "flex");
    assert.match(message.altText, /รายงานประจำวัน/);
    const body = message.contents.body.contents;
    assert.equal(body.some(({ type }) => type === "box"), expectedGauge);
    assert.match(body.find(({ type }) => type === "text").text, /65\s*%/);
    assert.equal(message.contents.hero, undefined);
  }
});

async function call(api, { method = "POST", authorization, headers } = {}) {
  let result;
  await api({ url: "/api/alerts/check", method, headers: { authorization, ...headers } }, {
    writeHead(status, responseHeaders) {
      result = { status, headers: responseHeaders };
      return this;
    },
    end(body) { result.payload = JSON.parse(body); },
  }, assert.fail);
  return result;
}

test("alert-check ต้องใช้ Bearer key และไม่ใช้ไฟล์ชั่วคราวบน Vercel", async () => {
  const authorized = { authorization: "Bearer mock-key" };
  const f = fixture({ env: { ALERT_DRY_RUN: "true" } });
  f.water(1.4);
  const api = createAlertCheckApi(f.options.env, f.options);
  assert.equal((await call(api, { method: "GET", ...authorized })).status, 405);
  assert.equal((await call(api)).status, 401);
  assert.equal((await call(api, { ...authorized, headers: { "content-length": "10" } })).status, 400);
  const result = await call(api, authorized);
  assert.equal(result.status, 200);
  assert.equal(result.payload.status, "dry-run");
  assert.equal(result.headers["Cache-Control"], "no-store");
  const serverless = createAlertCheckApi(f.options.env, { persistentHost: false, getWater: f.options.getWater });
  assert.equal((await call(serverless, authorized)).status, 503);
  const workerMode = createAlertCheckApi({ ...f.options.env, ALERT_RUNNER: "worker" }, f.options);
  assert.equal((await call(workerMode, authorized)).status, 503);
  assert.equal(f.calls.length, 0);
});

test("worker ตรวจระดับน้ำและเก็บสถานะ mock ได้โดยไม่ต้องเปิด HTTP server", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "flood-alert-worker-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const path = join(dir, "alert.json");
  const preload = `
    globalThis.fetch = async (input) => {
      const url = new URL(input);
      if (url.hostname !== "flood.pop.in.th" || url.pathname !== "/api_overview.php") {
        throw new Error("Unexpected upstream destination");
      }
      return Response.json({ stations: [{
        id: 22, name: "คลองบางบัว", online: true, measured_at: new Date().toISOString(),
        wl: 1.5, warn: 0, crit: 1,
      }] });
    };
  `;
  const worker = fileURLToPath(new URL("../server/alert-worker.js", import.meta.url));
  const child = spawn(process.execPath, [`--import=data:text/javascript,${encodeURIComponent(preload)}`, worker], {
    env: {
      ...process.env,
      ALERTS_ENABLED: "true", ALERT_DRY_RUN: "true", ALERT_RUNNER: "worker", ALERT_STATE_PATH: path,
      DATA_SOURCE_MODE: "popnix", BMA_DIRECT_ENABLED: "false", MONITORING_STORE_FILE: "", MONITORING_LOG: "off",
      LINE_CHANNEL_ACCESS_TOKEN: "", LINE_TARGET_ID: "", NODE_OPTIONS: "",
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  const exited = once(child, "close");
  const deadline = setTimeout(() => child.kill("SIGKILL"), 5_000);
  let stdout = "";
  let stderr = "";
  child.stdout.setEncoding("utf8").on("data", (chunk) => {
    stdout += chunk;
    if (stdout.includes('"status":"dry-run"')) child.kill("SIGTERM");
  });
  child.stderr.setEncoding("utf8").on("data", (chunk) => { stderr += chunk; });
  try {
    const [code, signal] = await exited;
    assert.equal(signal, null, stdout + stderr);
    assert.equal(code, 0, stderr);
    const state = JSON.parse(await readFile(`${path}.dry-run`, "utf8"));
    assert.equal(state.band, "critical");
    assert.equal(state.events[0].status, "dry-run");
  } finally {
    clearTimeout(deadline);
  }
});

test("งานตรวจอัตโนมัติไม่ส่ง Broadcast ข้ามระบบผู้ดูแล", () => {
  const f = fixture({ env: { ADMIN_REQUIRE_LOGIN: "true", LINE_DELIVERY_MODE: "broadcast" } });
  assert.equal(f.service, null);
  assert.equal(f.calls.length, 0);
});
