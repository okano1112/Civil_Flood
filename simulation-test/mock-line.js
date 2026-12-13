import { createAlertService } from "../server/alerts/service.js";
import { createAlertState } from "../server/alerts/store.js";

const PUSH_URL = "https://api.line.me/v2/bot/message/push";
const MOCK_TOKEN = "simulation-test-token";
const MOCK_TARGET = "U" + "0".repeat(32);
const RETRY_KEY = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function readMessage(url, request) {
  const headers = new Headers(request?.headers);
  if (url !== PUSH_URL || request?.method !== "POST" || headers.get("Content-Type") !== "application/json"
    || headers.get("Authorization") !== `Bearer ${MOCK_TOKEN}` || !RETRY_KEY.test(headers.get("X-Line-Retry-Key") ?? "")) {
    throw new Error("Unexpected LINE request in simulation");
  }

  const body = JSON.parse(request.body);
  const message = body?.messages?.[0];
  if (body?.to !== MOCK_TARGET || !Array.isArray(body.messages) || body.messages.length !== 1
    || message?.type !== "text" || typeof message.text !== "string" || !message.text.trim()) {
    throw new Error("Unexpected LINE message in simulation");
  }
  return message.text;
}

export function createMockLine({ now, getForecast } = {}) {
  let savedState = createAlertState();
  let activeCheck;
  const env = {
    ALERTS_ENABLED: "true",
    // Exercise the sender with the injected local transport below.
    ALERT_DRY_RUN: "false",
    ALERT_RECOVERY_ENABLED: "true",
    LINE_CHANNEL_ACCESS_TOKEN: MOCK_TOKEN,
    LINE_TARGET_ID: MOCK_TARGET,
  };
  if (getForecast) {
    env.ALERT_DAILY_REPORT_ENABLED = "true";
    env.ALERT_DAILY_REPORT_TIME = "07:00";
  }
  const alerts = createAlertService({
    env,
    now,
    log: () => {},
    getWater: () => activeCheck.reading,
    getForecast,
    store: {
      load: () => structuredClone(savedState),
      save: (state) => { savedState = structuredClone(state); },
    },
    requestLine(url, request) {
      activeCheck.messages.push(readMessage(url, request));
      return new Response(null, { status: activeCheck.responseStatus });
    },
  });
  if (!alerts) throw new Error("Could not initialize LINE simulation");

  return {
    async check(reading, responseStatus = 200) {
      if (activeCheck) return { status: "busy", event: null, messages: [] };
      const messages = [];
      activeCheck = { reading, responseStatus, messages };
      try {
        const result = await alerts.check();
        return { status: result.status, event: result.event ?? null, messages };
      } finally {
        activeCheck = undefined;
      }
    },
  };
}
