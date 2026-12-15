import { BANK_CM, SENSOR_RANGE, STAGE_RANGE, parseSimulationCm, scenarioAt } from "../src/simulation/model.js";
import { createAdminAccess } from "./admin/access.js";
import { createPresenterAccess } from "./simulation-auth.js";

const privateHeaders = {
  "Cache-Control": "private, no-store",
  "Vercel-CDN-Cache-Control": "no-store",
  "Referrer-Policy": "no-referrer",
  "X-Content-Type-Options": "nosniff",
};

function sendJson(response, status, body, headers) {
  return response.writeHead(status, {
    ...privateHeaders,
    "Content-Type": "application/json; charset=utf-8",
    ...headers,
  }).end(JSON.stringify(body));
}

export function createOverflowSimulationApi(options) {
  const { configured, auth } = createAdminAccess(options);
  const presenterAccess = createPresenterAccess(options);
  return async function handleOverflowSimulation(request, response) {
    const { searchParams } = new URL(request.url, "http://localhost");
    const presenter = presenterAccess(request);
    if (searchParams.has("action")) {
      if (searchParams.size !== 1) return sendJson(response, 400, { error: "ระบุเฉพาะ action หนึ่งครั้ง" });
      return presenter.handle(searchParams.get("action"), sendJson.bind(null, response));
    }
    if (request.method !== "GET") {
      return sendJson(response, 405, { error: "Method not allowed" }, { Allow: "GET" });
    }
    if (presenter.authenticated) return simulationResult(searchParams, response);
    if (!configured && !presenter.configured) return sendJson(response, 503, { error: "ระบบจำลองยังไม่ได้ตั้งค่า" });
    let user;
    try {
      user = configured && await auth.authenticate(request);
    } catch {
      return sendJson(response, 503, { error: "ตรวจสอบสิทธิ์ไม่ได้ กรุณาลองอีกครั้ง" });
    }
    if (!user) {
      if (searchParams.get("view") === "page") {
        return response.writeHead(302, { ...privateHeaders, Location: "/admin" }).end();
      }
      return sendJson(response, 401, { error: "กรุณาเข้าสู่ระบบผู้ดูแล" });
    }
    return simulationResult(searchParams, response);
  };
}

function simulationResult(searchParams, response) {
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
      ...privateHeaders,
      Location: `/simulation?${query}`,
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
