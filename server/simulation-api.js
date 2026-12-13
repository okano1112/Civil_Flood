import { BANK_CM, SENSOR_RANGE, STAGE_RANGE, parseSimulationCm, scenarioAt } from "../src/simulation/model.js";

function sendJson(response, status, body, headers) {
  return response.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    ...headers,
  }).end(JSON.stringify(body));
}

export function handleOverflowSimulation(request, response) {
  if (request.method !== "GET") {
    return sendJson(response, 405, { error: "Method not allowed" }, { Allow: "GET" });
  }

  const { searchParams } = new URL(request.url, "http://localhost");
  const stages = searchParams.getAll("stage");
  const sensors = searchParams.getAll("sensor");
  const views = searchParams.getAll("view");
  if (stages.length > 1 || sensors.length > 1 || views.length > 1
    || searchParams.size !== stages.length + sensors.length + views.length) {
    return sendJson(response, 400, { error: "Use stage, sensor and view at most once each" });
  }

  const stage = stages.length ? parseSimulationCm(stages[0], STAGE_RANGE) : STAGE_RANGE.initial;
  const sensor = sensors.length ? parseSimulationCm(sensors[0], SENSOR_RANGE) : SENSOR_RANGE.initial;
  if (stage === null || sensor === null) {
    return sendJson(response, 400, {
      error: `stage must be an integer from ${STAGE_RANGE.min} to ${STAGE_RANGE.max} and sensor from ${SENSOR_RANGE.min} to ${SENSOR_RANGE.max}`,
    });
  }

  if (views.length) {
    if (views[0] !== "page") return sendJson(response, 400, { error: "view must be page when provided" });
    const query = new URLSearchParams({ stage, sensor });
    return response.writeHead(302, {
      Location: `/simulation?${query}`,
      "Cache-Control": "no-store",
    }).end();
  }

  const scenario = scenarioAt(stage);
  return sendJson(response, 200, {
    simulation: true,
    bankCm: BANK_CM,
    stageCm: stage,
    sensorCm: sensor,
    overflowCm: Math.max(0, scenario.deltaCm),
    ...scenario,
  });
}
