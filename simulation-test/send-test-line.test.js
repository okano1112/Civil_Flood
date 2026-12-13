import assert from "node:assert/strict";
import test from "node:test";
import { createSimulationTestApi } from "./api.js";

const route = "/api/simulation-test/send-line";
const broadcastRoute = "/api/simulation-test/broadcast";
const broadcastQuery = "?scenario=warning&format=flex";
const broadcastEnv = {
  ALERT_DRY_RUN: "false",
  LINE_TEST_BROADCAST_ENABLED: "true",
  LINE_CHANNEL_ACCESS_TOKEN: "mock-channel-token",
};
const broadcastHeaders = { "idempotency-key": "81a87b20-d861-4f2f-ba24-bb59168ae45e" };
const testEnv = {
  ALERT_DRY_RUN: "false",
  LINE_CHANNEL_ACCESS_TOKEN: "mock-channel-token",
  LINE_TARGET_ID: "U" + "a".repeat(32),
  LINE_ALERT_API_KEY: "mock-postman-key",
};
const localHeaders = { host: "localhost:5173", origin: "http://localhost:5173" };

function fixture({ env = testEnv, hosted = false, requestLine = async () => new Response(null, { status: 200 }) } = {}) {
  const calls = [];
  const api = createSimulationTestApi({
    env, hosted,
    requestLine(url, request) {
      calls.push({ url, request });
      return requestLine(url, request);
    },
  });

  async function call({ path = route, query = "?scenario=warning", method = "POST", socket, headers = {} } = {}) {
    const result = {};
    await api({
      url: path + query, method, headers: { ...localHeaders, ...headers },
      socket: socket ?? { remoteAddress: "127.0.0.1" },
    }, {
      writeHead(status, responseHeaders) {
        result.status = status;
        result.headers = responseHeaders;
        return this;
      },
      end(body) { result.body = JSON.parse(body); },
    }, () => { result.next = true; });
    return result;
  }

  return { call, calls };
}

test("local Broadcast sends the same preview Flex to the OA audience without a target or typed API key", async () => {
  const fixtureLine = fixture({ env: broadcastEnv });
  const preview = await fixtureLine.call({ path: "/api/simulation-test", query: broadcastQuery });
  const sent = await fixtureLine.call({ path: broadcastRoute, query: broadcastQuery, headers: broadcastHeaders });
  assert.equal(sent.status, 200);
  assert.equal(sent.body.status, "accepted");
  assert.deepEqual(sent.body.flexMessage, preview.body.flexMessage);
  assert.match(sent.body.flexMessage.altText, /^\[ทดสอบจำลอง\]/);
  assert.equal(fixtureLine.calls.length, 1);
  const { url, request } = fixtureLine.calls[0];
  assert.equal(url, "https://api.line.me/v2/bot/message/broadcast");
  assert.equal(request.headers["X-Line-Retry-Key"], broadcastHeaders["idempotency-key"]);
  assert.deepEqual(JSON.parse(request.body), { messages: [preview.body.flexMessage] });
});

test("Broadcast rejects hosted, non-local and invalid requests before contacting LINE", async () => {
  const valid = { path: broadcastRoute, query: broadcastQuery, headers: broadcastHeaders };
  const f = fixture({ env: broadcastEnv });
  for (const headers of [{ origin: undefined }, { origin: "https://another-site.example" }, { host: "other.example" }]) {
    assert.equal((await f.call({ ...valid, headers: { ...broadcastHeaders, ...headers } })).status, 403);
  }
  assert.equal((await f.call({ ...valid, socket: { remoteAddress: "192.0.2.10" } })).status, 403);
  assert.equal((await f.call({ ...valid, method: "GET" })).status, 405);
  assert.equal((await f.call({ ...valid, headers: {} })).status, 400);
  assert.equal((await f.call({ ...valid, headers: { ...broadcastHeaders, "content-length": "1" } })).status, 400);
  assert.equal((await f.call({ ...valid, query: broadcastQuery + "&to=someone" })).status, 400);
  assert.equal((await f.call({ ...valid, query: "?scenario=warning" })).status, 400);
  assert.equal(f.calls.length, 0);

  const disabledOptions = [
    { hosted: true, env: broadcastEnv, status: 404 },
    { env: { ...broadcastEnv, ALERT_DRY_RUN: "true" }, status: 503 },
    { env: { ...broadcastEnv, LINE_TEST_BROADCAST_ENABLED: "false" }, status: 503 },
    { env: { ...broadcastEnv, LINE_CHANNEL_ACCESS_TOKEN: "" }, status: 503 },
  ];
  for (const { status, ...config } of disabledOptions) {
    const disabled = fixture(config);
    assert.equal((await disabled.call(valid)).status, status);
    assert.equal(disabled.calls.length, 0);
  }
});

test("LINE simulation sends only the selected built-in synthetic message to its configured target", async () => {
  const f = fixture();
  const warning = await f.call();
  const overflow = await f.call({ query: "?scenario=overflow" });
  assert.equal(warning.status, 200);
  assert.equal(warning.headers["Cache-Control"], "no-store");
  assert.equal(warning.body.status, "accepted");
  assert.match(warning.body.message, /^\[ทดสอบจำลอง\] ถึงเกณฑ์เตือน\nข้อมูลสังเคราะห์/);
  assert.match(warning.body.message, /ระดับน้ำ 0\.90 ม\.รทก\./);
  assert.match(overflow.body.message, /^\[ทดสอบจำลอง\] น้ำล้นขอบคลอง\nข้อมูลสังเคราะห์/);
  assert.match(overflow.body.message, /ระดับน้ำ 1\.15 ม\.รทก\./);
  assert.equal(f.calls.length, 2);

  for (const [index, result] of [warning, overflow].entries()) {
    const { url, request } = f.calls[index];
    assert.equal(url, "https://api.line.me/v2/bot/message/push");
    assert.equal(request.method, "POST");
    assert.equal(request.headers.Authorization, `Bearer ${testEnv.LINE_CHANNEL_ACCESS_TOKEN}`);
    assert.match(request.headers["X-Line-Retry-Key"], /^[0-9a-f-]{36}$/i);
    assert.deepEqual(JSON.parse(request.body), {
      to: testEnv.LINE_TARGET_ID, messages: [{ type: "text", text: result.body.message }],
    });
  }
  assert.notEqual(f.calls[0].request.headers["X-Line-Retry-Key"], f.calls[1].request.headers["X-Line-Retry-Key"]);
});

test("local browsers can use IPv4, IPv6, mapped IPv4 and HTTPS with the matching origin", async () => {
  const f = fixture();
  const local = [
    { remoteAddress: "127.0.0.1", host: "127.0.0.1:5173", protocol: "http" },
    { remoteAddress: "::1", host: "[::1]:5173", protocol: "http" },
    { remoteAddress: "::ffff:127.0.0.1", host: "localhost:5173", protocol: "http" },
    { remoteAddress: "0:0:0:0:0:ffff:7f00:1", host: "[::ffff:7f00:1]:5173", protocol: "http" },
    { remoteAddress: "::1", host: "localhost:5173", protocol: "https" },
  ];
  for (const { remoteAddress, host, protocol } of local) {
    const result = await f.call({
      socket: { remoteAddress, encrypted: protocol === "https" }, headers: { host, origin: `${protocol}://${host}` },
    });
    assert.equal(result.status, 200, `${remoteAddress} ${host} ${protocol}`);
  }
});

test("LINE simulation rejects remote socket, DNS-rebinding hosts and mismatched origins before sending", async () => {
  const f = fixture();
  const rejected = [
    { socket: { remoteAddress: "192.168.0.55" }, headers: { "x-forwarded-for": "127.0.0.1" } },
    { socket: { remoteAddress: "::ffff:192.168.1.2" } },
    { socket: { remoteAddress: "::" } },
    { socket: {} },
    { headers: { host: "localhost.attacker.test:5173", origin: "http://localhost.attacker.test:5173" } },
    { headers: { host: "127.0.0.1@attacker.test:5173", origin: "http://127.0.0.1@attacker.test:5173" } },
    { headers: { host: "[2001:db8::1]:5173", origin: "http://[2001:db8::1]:5173" } },
    { headers: { host: "127.0.0.999:5173", origin: "http://127.0.0.999:5173" } },
    { headers: { host: "localhost:99999", origin: "http://localhost:99999" } },
    { headers: { origin: "http://localhost:5174" } },
    { headers: { origin: "https://localhost:5173" } },
    { headers: { origin: "http://localhost:5173/" } },
    { headers: { origin: "null" } },
    { headers: { origin: "http://localhost:5174", authorization: `Bearer ${testEnv.LINE_ALERT_API_KEY}` } },
  ];
  for (const request of rejected) assert.equal((await f.call(request)).status, 403, JSON.stringify(request));
  assert.equal(f.calls.length, 0);
});

test("Postman can send only on loopback with a valid app key when Origin is absent", async () => {
  const f = fixture();
  const headers = { origin: undefined };
  const unauthorized = await f.call({ headers });
  assert.equal(unauthorized.status, 401);
  assert.equal(unauthorized.headers["WWW-Authenticate"], "Bearer");
  assert.equal((await f.call({ headers: { ...headers, authorization: "Bearer wrong-key" } })).status, 401);
  const authorized = { ...headers, authorization: `Bearer ${testEnv.LINE_ALERT_API_KEY}` };
  assert.equal((await f.call({ headers: authorized, socket: { remoteAddress: "10.0.0.5" } })).status, 403);
  assert.equal((await fixture({ env: { ...testEnv, LINE_ALERT_API_KEY: "" } }).call({ headers: authorized })).status, 403);
  assert.equal(f.calls.length, 0);
  assert.equal((await f.call({ headers: authorized })).status, 200);
  assert.equal(f.calls.length, 1);
});

test("hosted preview does not push and hosted sends require the dedicated Bearer key", async () => {
  const env = {
    ...testEnv, ALERT_DRY_RUN: "true",
    LINE_TEST_API_KEY: "mock-hosted-test-key",
    LINE_TEST_TARGET_ID: "C" + "b".repeat(32),
  };
  const f = fixture({ env, hosted: true });
  const query = "?scenario=warning&format=flex";
  const remote = {
    query,
    socket: { remoteAddress: "192.0.2.10" },
    headers: { host: "flood.example.com", origin: "https://flood.example.com" },
  };
  const preview = await f.call({ ...remote, path: "/api/simulation-test" });
  assert.equal(preview.status, 200);
  assert.equal(preview.body.steps[0].waterLevel, 0.9);
  assert.match(preview.body.flexMessage.altText, /^\[ทดสอบจำลอง\]/);
  assert.equal(f.calls.length, 0);

  for (const authorization of [undefined, "Bearer wrong-key", `Bearer ${env.LINE_ALERT_API_KEY}`]) {
    const denied = await f.call({ ...remote, headers: { ...remote.headers, authorization } });
    assert.equal(denied.status, 401);
    assert.equal(denied.headers["WWW-Authenticate"], "Bearer");
  }
  assert.equal((await f.call()).status, 401, "hosted sending does not inherit the local same-origin bypass");
  const headers = { ...remote.headers, authorization: `Bearer ${env.LINE_TEST_API_KEY}` };
  const disabled = fixture({ env: { ...env, LINE_TEST_API_KEY: "" }, hosted: true });
  assert.equal((await disabled.call({ ...remote, headers })).status, 503);
  assert.equal(disabled.calls.length, 0);
  assert.equal((await f.call({ ...remote, headers: { ...headers, "content-length": "1" } })).status, 400);
  assert.equal((await f.call({ ...remote, headers, query: query + "&target=another-recipient" })).status, 400);
  assert.equal(f.calls.length, 0);

  const sent = await f.call({ ...remote, headers });
  assert.equal(sent.status, 200);
  assert.equal(sent.body.status, "accepted");
  assert.equal(sent.headers["Cache-Control"], "no-store");
  assert.deepEqual(sent.body.flexMessage, preview.body.flexMessage);
  assert.equal(f.calls.length, 1);
  assert.deepEqual(JSON.parse(f.calls[0].request.body), {
    to: env.LINE_TEST_TARGET_ID, messages: [preview.body.flexMessage],
  });
});

test("simulation uses the optional test recipient on localhost and falls back to the regular target on hosted setups", async () => {
  const testTarget = "U" + "b".repeat(32);
  const local = fixture({ env: { ...testEnv, LINE_TEST_TARGET_ID: testTarget } });
  assert.equal((await local.call()).status, 200);
  assert.equal(JSON.parse(local.calls[0].request.body).to, testTarget);

  const env = { ...testEnv, LINE_TEST_API_KEY: "mock-hosted-test-key" };
  const hosted = fixture({ env, hosted: true });
  const headers = { origin: undefined, authorization: "Bearer mock-hosted-test-key" };
  assert.equal((await hosted.call({ headers })).status, 200);
  assert.equal(JSON.parse(hosted.calls[0].request.body).to, testEnv.LINE_TARGET_ID);

  const invalid = fixture({ env: { ...env, LINE_TEST_TARGET_ID: "invalid" }, hosted: true });
  assert.equal((await invalid.call({ headers })).status, 503);
  assert.equal(invalid.calls.length, 0);
});

test("simulation Flex preview never pushes and matches the exact warning, overflow and daily LINE payloads", async () => {
  const f = fixture({ env: { ...testEnv, LINE_PUBLIC_BASE_URL: "https://flood.example.com" } });
  const headers = { origin: undefined, authorization: `Bearer ${testEnv.LINE_ALERT_API_KEY}` };
  for (const [scenario, level, kind, stage] of [["warning", 0.9, "warning", -10], ["overflow", 1.15, "critical", 15], ["daily", 0.7, "daily", -30]]) {
    const query = `?scenario=${scenario}&format=flex`;
    const before = f.calls.length;
    const preview = await f.call({ path: "/api/simulation-test", query, headers: { origin: undefined } });
    assert.equal(preview.status, 200);
    assert.equal(f.calls.length, before);
    assert.equal(preview.body.steps[0].waterLevel, level);
    assert.equal(preview.body.steps[0].lineEvent, kind);
    assert.equal(preview.body.flexMessage.type, "flex");
    assert.equal(preview.body.flexMessage.contents.type, "bubble");
    assert.equal(preview.body.flexMessage.contents.hero.type, "box");
    const hero = JSON.stringify(preview.body.flexMessage.contents.hero);
    assert.match(hero, /"text":"หน้าตัดคลองบางบัว"/);
    assert.match(hero, /"text":"ตลิ่ง · วิกฤต"/);
    assert.match(hero, /"text":"-1\.20"/);
    if (kind !== "daily") {
      const body = JSON.stringify(preview.body.flexMessage.contents.body);
      assert.match(body, /ข้อมูลจำลองสำหรับทดสอบ/);
      assert.match(body, kind === "warning" ? /ต่ำกว่าเกณฑ์วิกฤต/ : /สูงกว่าเกณฑ์วิกฤต/);
    }
    assert.equal(preview.body.flexMessage.contents.footer.contents[0].action.uri, `https://flood.example.com/simulation?stage=${stage}`);

    const result = await f.call({ query, headers });
    assert.equal(result.status, 200);
    assert.equal(result.body.status, "accepted");
    assert.equal(result.body.format, "flex");
    assert.deepEqual(result.body.step, preview.body.steps[0]);
    assert.match(result.body.message, /^\[ทดสอบจำลอง\]/);
    assert.deepEqual(result.body.flexMessage, preview.body.flexMessage);
    assert.equal(f.calls.length, before + 1);
    assert.deepEqual(JSON.parse(f.calls.at(-1).request.body), {
      to: testEnv.LINE_TARGET_ID, messages: [preview.body.flexMessage],
    });
  }
});

test("the test-only HTTPS image URL reaches the LINE Flex request without a website origin", async () => {
  const imageUrl = "https://images.example.org/flood/canal-cross-section.png";
  const f = fixture({ env: { ...testEnv, LINE_TEST_IMAGE_URL: imageUrl } });
  const query = "?scenario=warning&format=flex";
  const preview = await f.call({ path: "/api/simulation-test", query });
  assert.equal(preview.body.flexMessage.contents.hero.url, imageUrl);
  assert.equal(preview.body.flexMessage.contents.footer, undefined);
  assert.equal(f.calls.length, 0);
  assert.equal((await f.call({ query })).status, 200);
  assert.deepEqual(JSON.parse(f.calls[0].request.body).messages, [preview.body.flexMessage]);
});

test("LINE simulation requires a bodyless POST, a fixed scenario and explicit sending configuration", async () => {
  const f = fixture();
  const get = await f.call({ method: "GET" });
  assert.equal(get.status, 405);
  assert.equal(get.headers.Allow, "POST");
  for (const query of ["", "?scenario=flood", "?scenario=warning&scenario=overflow", "?scenario=warning&message=test",
    "?scenario=daily&format=html", "?scenario=daily&format=flex&format=flex"]) {
    assert.equal((await f.call({ query })).status, 400);
  }
  for (const headers of [{ "content-length": "1" }, { "transfer-encoding": "chunked" }]) {
    assert.equal((await f.call({ headers })).status, 400);
  }
  assert.equal(f.calls.length, 0);
  for (const env of [{}, { ...testEnv, ALERT_DRY_RUN: "true" }, { ...testEnv, LINE_TARGET_ID: "invalid" }]) {
    const blocked = fixture({ env });
    assert.equal((await blocked.call()).status, 503);
    assert.equal(blocked.calls.length, 0);
  }
});

test("LINE simulation sends once per request, guards concurrent clicks and hides upstream errors", async () => {
  let release;
  const active = new Promise((resolve) => { release = resolve; });
  const f = fixture({ requestLine: () => active });
  const pending = f.call();
  try {
    assert.equal((await f.call()).status, 409);
  } finally {
    release(Response.json({ message: "hidden upstream diagnostic" }, { status: 403 }));
  }
  const failed = await pending;
  assert.equal(failed.status, 502);
  assert.match(failed.body.error, /LINE ปฏิเสธ/);
  assert.doesNotMatch(failed.body.error, /hidden upstream diagnostic/);
  assert.equal(f.calls.length, 1);

  const limited = fixture({ requestLine: async () => new Response(null, { status: 429 }) });
  assert.equal((await limited.call()).status, 429);
  assert.equal(limited.calls.length, 1);
  const unreachable = fixture({ requestLine: async () => { throw new Error("hidden network error"); } });
  assert.match((await unreachable.call()).body.error, /เชื่อมต่อ LINE/);
  assert.equal(unreachable.calls.length, 1);
});

test("LINE simulation returns a timeout without resending", async (t) => {
  t.mock.method(AbortSignal, "timeout", () => AbortSignal.abort(new DOMException("timeout", "TimeoutError")));
  const f = fixture({ requestLine: async (_url, { signal }) => signal.throwIfAborted() });
  const result = await f.call();
  assert.equal(result.status, 504);
  assert.match(result.body.error, /LINE ตอบช้า/);
  assert.equal(f.calls.length, 1);
});
