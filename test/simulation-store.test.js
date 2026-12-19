import assert from "node:assert/strict";
import test from "node:test";
import { BlobAccessError, BlobError, BlobPreconditionFailedError } from "@vercel/blob";
import { createSimulationStore } from "../server/admin/simulation-store.js";

const env = { BLOB_READ_WRITE_TOKEN: "stub" };
const pathname = "admin/simulation-alerts.json";
const state = { active: true, band: "warning" };
const privateJson = (data, etag = '"v1"') => ({
  statusCode: 200, stream: new Response(data).body, blob: { pathname, etag, contentType: "application/json" },
});

test("Production uses Vercel OIDC for the bound store and Preview has no store", async (t) => {
  const config = { VERCEL_ENV: "production", BLOB_STORE_ID: "store_stub" };
  assert.equal(createSimulationStore({ ...config, ...env, VERCEL_ENV: "preview" }), null);
  assert.equal(createSimulationStore({ ...config, ...env, VERCEL_ENV: "development" }), null);
  const sdk = {
    get: t.mock.fn(async () => null),
    put: t.mock.fn(async () => ({ pathname, etag: '"v1"' })),
  };
  const store = createSimulationStore(config, sdk);
  assert.equal((await store.read()).value, null);
  assert.equal(await store.write(state, null), true);
  for (const operation of [sdk.get, sdk.put]) {
    const options = operation.mock.calls[0].arguments.at(-1);
    assert.equal(options.storeId, config.BLOB_STORE_ID);
    assert.equal(options.token, undefined);
    assert.equal(options.oidcToken, undefined);
    assert.equal(options.access, "private");
  }
});

test("simulation state is private, uncached and always uses the same blob", async (t) => {
  assert.equal(createSimulationStore({}), null);
  assert.equal(createSimulationStore({ BLOB_READ_WRITE_TOKEN: " " }), null);
  const replies = [null, privateJson(JSON.stringify(state))];
  const sdk = {
    get: t.mock.fn(async () => replies.shift()),
    put: t.mock.fn(async () => ({ pathname, etag: '"v1"' })),
  };
  const store = createSimulationStore(env, sdk);
  assert.deepEqual(await store.read(), { value: null, etag: null });
  assert.equal(await store.write(state, null), true);
  const { value, etag } = await store.read();
  assert.deepEqual(value, state);
  assert.equal(etag, '"v1"');
  assert.equal(await store.write({ active: false }, etag), true);
  for (const call of [...sdk.get.mock.calls, ...sdk.put.mock.calls]) {
    const options = call.arguments.at(-1);
    assert.equal(call.arguments[0], pathname);
    assert.equal(options.access, "private");
    assert.equal(options.token, env.BLOB_READ_WRITE_TOKEN);
    assert.ok(options.abortSignal instanceof AbortSignal);
  }
  for (const call of sdk.get.mock.calls) assert.equal(call.arguments[1].useCache, false);
  const [create, update] = sdk.put.mock.calls.map((call) => call.arguments[2]);
  assert.equal(create.allowOverwrite, false);
  assert.equal(create.addRandomSuffix, false);
  assert.equal(create.contentType, "application/json");
  assert.equal(create.ifMatch, undefined);
  assert.equal(update.ifMatch, '"v1"');
});

test("only write conflicts return false, including two first writers", async () => {
  const errors = [new BlobError("This blob already exists"), new BlobPreconditionFailedError(), new BlobAccessError()];
  const store = createSimulationStore(env, {
    async put() {
      if (errors.length) throw errors.shift();
      return { pathname: "wrong.json", etag: '"v2"' };
    },
  });
  assert.equal(await store.write(state, null), false);
  assert.equal(await store.write(state, '"v1"'), false);
  await assert.rejects(store.write(state, null), BlobAccessError);
  await assert.rejects(store.write(state, null), /Invalid simulation write result/);
});

test("malformed or oversize state cannot silently reset or overwrite the alert", async (t) => {
  const replies = [
    privateJson("not json"), privateJson("null"), privateJson("[]"), privateJson("{}", ""),
    privateJson(JSON.stringify({ x: "ก".repeat(6000) })),
  ];
  const put = t.mock.fn();
  const store = createSimulationStore(env, { get: async () => replies.shift(), put });
  for (const _ of [...replies]) await assert.rejects(store.read());
  for (const tag of ["", "*", "a,b", undefined]) await assert.rejects(store.write(state, tag));
  await assert.rejects(store.write(null, null));
  await assert.rejects(store.write({ x: "ก".repeat(6000) }, null));
  assert.equal(put.mock.callCount(), 0);
});

test("store deadline also bounds a stalled SDK call", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const stalled = () => new Promise(() => {});
  const store = createSimulationStore(env, { get: stalled, put: stalled });
  const reading = assert.rejects(store.read(), /timed out/);
  const writing = assert.rejects(store.write(state, null), /timed out/);
  t.mock.timers.tick(3000);
  await Promise.all([reading, writing]);
});
