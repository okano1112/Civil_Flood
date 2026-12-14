import test from "node:test";
import assert from "node:assert/strict";
import { acceptAttempt, beginAttempt, readAttempt } from "./delivery.js";

test("refresh preserves a pending broadcast key, acceptance and the retry deadline", () => {
  const values = new Map();
  const storage = { getItem: (key) => values.get(key), setItem: (key, value) => values.set(key, value) };
  const attempt = beginAttempt(storage, "slot", "preview", null, 1000);
  assert.equal(beginAttempt(storage, "slot", "preview", null, 2000).key, attempt.key);
  assert.equal(readAttempt(storage, "slot", "new-card", 2000), null);
  acceptAttempt(storage, "slot", attempt, true);
  assert.equal(beginAttempt(storage, "slot", "preview", null, 3000).state, "accepted");
  assert.equal(readAttempt(storage, "slot", "preview", 4000).historyPending, true);
  assert.equal(beginAttempt(storage, "slot", "preview", null, 86400000).state, "expired");
  assert.equal(beginAttempt(storage, "station", "live", "observation", 1000).key, "observation");
});
