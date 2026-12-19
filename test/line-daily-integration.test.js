import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { createApiRouter } from "../server/api-router.js";

test("protected Node check wires the daily forecast and writes the report once in dry run", async (t) => {
  const folder = await mkdtemp(join(tmpdir(), "flood-daily-route-"));
  t.after(() => rm(folder, { recursive: true, force: true }));
  const stateFile = join(folder, "alerts.json");
  const upstreams = [];
  const router = createApiRouter({
    now: () => Date.parse("2026-12-10T00:15:00Z"),
    env: {
      ALERTS_ENABLED: "true",
      ALERT_DRY_RUN: "true",
      ALERT_DAILY_REPORT_ENABLED: "true",
      ALERT_DAILY_REPORT_TIME: "07:00",
      ALERT_RAIN_FORECAST_ENABLED: "true",
      ALERT_STATE_PATH: stateFile,
      LINE_ALERT_API_KEY: "test-key",
      MONITORING_LOG: "off",
    },
    async request(url) {
      upstreams.push(url.hostname);
      if (url.hostname === "flood.pop.in.th") {
        return Response.json({
          stations: [{
            id: 22, name: "คลองบางบัวทดสอบ", river: "คลองบางบัว",
            wl: 0.25, warn: 0.8, crit: 1, measured_at: "2026-12-10 07:10:00", online: true,
          }],
        }, { headers: { "Cache-Control": "public, max-age=60" } });
      }
      assert.equal(url.hostname, "api.open-meteo.com");
      return Response.json({
        utc_offset_seconds: 25_200,
        daily_units: { precipitation_probability_max: "%", precipitation_sum: "mm" },
        daily: { time: ["2026-12-10"], precipitation_probability_max: [65], precipitation_sum: [4.5] },
      });
    },
  });

  async function check(key) {
    const result = {};
    await router({
      method: "POST",
      url: "/api/alerts/check",
      headers: { authorization: `Bearer ${key}` },
    }, {
      writeHead(status) { result.status = status; return this; },
      end(body) { result.body = JSON.parse(body); },
    }, () => assert.fail("alert route did not match"));
    return result;
  }

  assert.equal((await check("wrong")).status, 401);
  assert.deepEqual(upstreams, []);
  const { status, body } = await check("test-key");
  assert.equal(status, 200);
  assert.deepEqual(body, { status: "dry-run", band: "normal", event: "daily" });
  assert.equal((await check("test-key")).body.status, "idle");
  assert.deepEqual(upstreams, ["flood.pop.in.th", "api.open-meteo.com"]);

  const state = JSON.parse(await readFile(`${stateFile}.dry-run`, "utf8"));
  assert.equal(state.dailyReportDate, "2026-12-10");
  assert.equal(state.events.length, 1);
  assert.equal(state.events[0].kind, "daily");
});
