import assert from "node:assert/strict";
import test from "node:test";
import { CAMPUS } from "../src/config.js";
import { createRainForecast } from "../server/providers/rainForecast.js";

const now = () => Date.parse("2026-12-09T17:00:01Z");
const day = "2026-12-10";

function forecastResponse(probability, amount, date = day) {
  return Response.json({
    timezone: "Asia/Bangkok",
    utc_offset_seconds: 25_200,
    daily_units: { precipitation_probability_max: "%", precipitation_sum: "mm" },
    daily: { time: [date], precipitation_probability_max: [probability], precipitation_sum: [amount] },
  });
}

test("daily rain forecast requests the Bangkok day and fixed SPU coordinates with no credentials", async () => {
  let count = 0;
  const forecast = createRainForecast({ now, request: async (url, options) => {
    count++;
    assert.equal(url.origin + url.pathname, "https://api.open-meteo.com/v1/forecast");
    assert.deepEqual(Object.fromEntries(url.searchParams), {
      latitude: String(CAMPUS.lat),
      longitude: String(CAMPUS.lng),
      daily: "precipitation_probability_max,precipitation_sum",
      precipitation_unit: "mm",
      timezone: "Asia/Bangkok",
      forecast_days: "1",
    });
    assert.equal(options.method, "GET");
    assert.equal(options.redirect, "error");
    assert.ok(options.signal instanceof AbortSignal);
    return forecastResponse(73, 2.5);
  } });

  assert.equal(await forecast("2026-12-09"), null);
  assert.equal(await forecast("2026-02-31"), null);
  assert.equal(await forecast(), null);
  assert.equal(count, 0);
  assert.deepEqual(await forecast(day), { date: day, probabilityPercent: 73, precipitationMm: 2.5 });
  assert.equal(count, 1);
});

test("daily rain forecast preserves zero and separates partial from completely missing data", async () => {
  const read = (probability, amount) => createRainForecast({ now, request: async () => forecastResponse(probability, amount) })(day);
  assert.deepEqual(await read(0, 0), { date: day, probabilityPercent: 0, precipitationMm: 0 });
  assert.deepEqual(await read(null, 0), { date: day, probabilityPercent: null, precipitationMm: 0 });
  assert.deepEqual(await read(100, -1), { date: day, probabilityPercent: 100, precipitationMm: null });
  assert.equal(await read(101, "7"), null);
  assert.equal(await read(null, null), null);
});

test("daily rain forecast rejects the wrong response day, timezone offset or units", async () => {
  const wrongDate = createRainForecast({ now, request: async () => forecastResponse(80, 4, "2026-12-11") });
  assert.equal(await wrongDate(day), null);

  const payload = await forecastResponse(80, 4).json();
  payload.utc_offset_seconds = 0;
  const read = createRainForecast({ now, request: async () => Response.json(payload) });
  assert.equal(await read(day), null);

  payload.utc_offset_seconds = 25_200;
  payload.daily_units.precipitation_sum = "inch";
  assert.deepEqual(await read(day), { date: day, probabilityPercent: 80, precipitationMm: null });
});

test("daily rain forecast has no parse fallback for an upstream outage, oversized response or timeout", async () => {
  const read = (request) => createRainForecast({ now, request })(day);
  await assert.rejects(read(async () => new Response(null, { status: 503 })), { reason: "http_error", status: 503 });
  await assert.rejects(read(async () => Response.json("x".repeat(17 * 1024))), { reason: "response_too_large" });
  await assert.rejects(read(async () => new Response("{invalid", { headers: { "Content-Type": "application/json" } })), {
    reason: "invalid_json",
  });
  await assert.rejects(read(async () => { throw new DOMException("mock timeout", "TimeoutError"); }), { reason: "timeout" });
});
