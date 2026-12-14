import assert from "node:assert/strict";
import { Readable } from "node:stream";
import test from "node:test";
import { createLineAlertApi, createLineSender } from "../server/line.js";
import { buildLineFlex } from "../server/alerts/flex-message.js";

const env = {
  LINE_CHANNEL_ACCESS_TOKEN: "test-channel-token",
  LINE_TARGET_ID: "U" + "a".repeat(32),
  LINE_ALERT_API_KEY: "test-api-key",
  ALERT_DRY_RUN: "false",
};
const retryKey = "123e4567-e89b-42d3-a456-426614174000";

async function call(api, { url = "/api/alerts/line", method = "POST", headers, body = '{"message":"ทดสอบ"}' } = {}) {
  const request = Object.assign(Readable.from([Buffer.from(body)]), {
    url, method,
    headers: {
      "authorization": `Bearer ${env.LINE_ALERT_API_KEY}`,
      "content-type": "application/json",
      ...headers,
    },
  });
  const result = {};
  await api(request, {
    writeHead(status, headers) {
      result.status = status;
      result.headers = headers;
      return this;
    },
    end(payload) {
      result.payload = JSON.parse(payload);
    },
  }, () => { result.next = true; });
  return result;
}

test("ป้องกันการส่ง LINE เมื่อยังไม่ตั้งค่าหรือคำขอไม่ผ่านการตรวจสอบ", async () => {
  const requestLine = () => assert.fail("Invalid requests must not contact LINE");
  const api = createLineAlertApi(env, { requestLine });
  assert.deepEqual(await call(api, { url: "/api/popnix/api_overview.php" }), { next: true });
  assert.equal((await call(api, { method: "GET" })).status, 405);
  assert.equal((await call(createLineAlertApi({}, { requestLine }))).status, 503);
  assert.equal((await call(api, { headers: { authorization: "Bearer wrong-key" } })).status, 401);
  assert.equal((await call(api, { headers: { "content-type": "text/plain" } })).status, 415);
  assert.equal((await call(api, { headers: { "idempotency-key": "invalid" } })).status, 400);
  assert.equal((await call(api, { body: "{" })).status, 400);
  assert.equal((await call(api, { body: '{"message":"ทดสอบ","to":"other"}' })).status, 400);
  const longMessage = JSON.stringify({ message: "🚨".repeat(2_501) });
  assert.equal((await call(api, { body: longMessage })).status, 400);
  assert.equal((await call(api, { body: " ".repeat(32_769) })).status, 413);
});

test("ส่งข้อความไทยถึงผู้รับที่กำหนดและใช้ UUID เดิมเมื่อส่งซ้ำ", async () => {
  const calls = [];
  const api = createLineAlertApi(env, {
    requestLine: async (url, options) => {
      calls.push({ url, options });
      return calls.length === 1
        ? Response.json({}, { headers: { "X-Line-Request-Id": "original" } })
        : Response.json({}, { status: 409, headers: { "X-Line-Accepted-Request-Id": "original" } });
    },
  });
  const headers = { "idempotency-key": retryKey };
  const sent = await call(api, { headers });
  const duplicate = await call(api, { headers });
  assert.equal(sent.status, 200);
  assert.equal(duplicate.status, 200);
  assert.deepEqual(sent.payload, { status: "accepted", requestId: "original", duplicate: false });
  assert.deepEqual(duplicate.payload, { ...sent.payload, duplicate: true });
  assert.equal(sent.headers["Idempotency-Key"], retryKey);
  for (const { url, options } of calls) {
    assert.equal(url, "https://api.line.me/v2/bot/message/push");
    assert.equal(options.method, "POST");
    assert.equal(options.headers.Authorization, `Bearer ${env.LINE_CHANNEL_ACCESS_TOKEN}`);
    assert.equal(options.headers["X-Line-Retry-Key"], retryKey);
    assert.deepEqual(JSON.parse(options.body), {
      to: env.LINE_TARGET_ID, messages: [{ type: "text", text: "ทดสอบ" }],
    });
  }
});

test("ส่งคืนสถานะ LINE โดยไม่เปิดเผยรายละเอียด upstream และคืนคีย์สำหรับส่งซ้ำ", async () => {
  const api = createLineAlertApi(env, {
    requestLine: async () => Response.json({ message: "upstream detail" }, {
      status: 429, headers: { "Retry-After": "60", "X-Line-Request-Id": "limited" },
    }),
  });
  const result = await call(api);
  assert.equal(result.status, 429);
  assert.equal(result.payload.lineStatus, 429);
  assert.equal(result.payload.requestId, "limited");
  assert.ok(!JSON.stringify(result.payload).includes("upstream detail"));
  assert.equal(result.headers["Retry-After"], "60");
  assert.match(result.headers["Idempotency-Key"], /^[\da-f-]{36}$/);
});

test("manual dry run ยังต้องตรวจคีย์และไม่เรียก LINE", async () => {
  const api = createLineAlertApi({ ...env, ALERT_DRY_RUN: "true" }, { requestLine: () => assert.fail() });
  assert.equal((await call(api, { headers: { authorization: "Bearer wrong-key" } })).status, 401);
  const result = await call(api);
  assert.equal(result.status, 200);
  assert.deepEqual(result.payload, { status: "dry-run" });
});

test("ตัวส่ง LINE รองรับ Flex ภายใน ส่วน manual API รับข้อความแบบ string", async () => {
  const flex = buildLineFlex({ message: "รายงานระดับน้ำคลองบางบัว", kind: "daily" });
  const calls = [];
  const requestLine = async (_url, request) => {
    calls.push(JSON.parse(request.body));
    return new Response(null, { status: 200 });
  };
  const sendLine = createLineSender(env, { requestLine });
  assert.equal((await sendLine(flex, retryKey)).kind, "accepted");
  assert.deepEqual(calls[0], { to: env.LINE_TARGET_ID, messages: [flex] });

  const api = createLineAlertApi(env, { requestLine });
  assert.equal((await call(api, { body: JSON.stringify({ message: flex }) })).status, 400);
  assert.equal(calls.length, 1);
});

test("manual API uses broadcast delivery without a target and keeps authorization", async () => {
  const calls = [];
  const api = createLineAlertApi({ ...env, LINE_DELIVERY_MODE: "broadcast", LINE_TARGET_ID: "" }, {
    requestLine: async (url, options) => {
      calls.push({ url, options });
      return new Response(null, { status: 200 });
    },
  });
  assert.equal((await call(api, { headers: { authorization: "Bearer wrong-key" } })).status, 401);
  assert.equal(calls.length, 0);
  const result = await call(api, { headers: { "idempotency-key": retryKey } });
  assert.equal(result.status, 200);
  assert.equal(result.payload.status, "accepted");
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "https://api.line.me/v2/bot/message/broadcast");
  assert.deepEqual(JSON.parse(calls[0].options.body), { messages: [{ type: "text", text: "ทดสอบ" }] });
  assert.equal(calls[0].options.headers["X-Line-Retry-Key"], retryKey);
});

test("manual API fails closed when live sending is not explicitly enabled", async () => {
  for (const value of [undefined, "true", "invalid"]) {
    const api = createLineAlertApi({ ...env, ALERT_DRY_RUN: value, LINE_DELIVERY_MODE: "broadcast", LINE_TARGET_ID: "" }, {
      requestLine: () => assert.fail("Dry run must not contact LINE"),
    });
    assert.deepEqual((await call(api)).payload, { status: "dry-run" });
  }
});

test("Admin-only broadcast cannot be bypassed by the older text endpoint, preview deployments stay dry", async () => {
  const config = { ...env, LINE_DELIVERY_MODE: "broadcast", ADMIN_REQUIRE_LOGIN: "true" };
  let sent = false;
  const requestLine = async () => { sent = true; return new Response(); };
  assert.equal((await call(createLineAlertApi(config, { requestLine }))).status, 403);
  const preview = createLineAlertApi({ ...env, VERCEL_ENV: "preview" }, { requestLine });
  assert.equal((await call(preview)).payload.status, "dry-run");
  assert.equal(sent, false);
});
