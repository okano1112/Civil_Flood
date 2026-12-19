import { createHash } from "node:crypto";
import { APP_NAME } from "../../src/config.js";
import { buildSimulationTestFlex } from "../../simulation-test/api.js";
import { buildLineFlex } from "../alerts/flex-message.js";
import { formatAlertTime, waterUnit } from "../alerts/messages.js";
import { STATION_ID } from "../providers/popnix.js";
import { monitoringConfig } from "../services/config.js";
import { waterStatus } from "../services/validation.js";
import { linePreviewId } from "../line.js";

const labels = { normal: "ต่ำกว่าเกณฑ์เตือน", warning: "เฝ้าระวัง", critical: "วิกฤต" };

// A station observation has one operation across browser tabs, operators and serverless instances.
// Use UUIDv8 (application-defined SHA-256 payload) for the database and LINE retry key.
function observationId(time) {
  const bytes = createHash("sha256").update(`bimclub:water:${STATION_ID}:${time}`).digest();
  bytes[6] = (bytes[6] & 0x0f) | 0x80;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = bytes.toString("hex", 0, 16);
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join("-");
}

export async function buildAdminPreview(scenario, env, getWater, now) {
  if (scenario !== "live") {
    const sample = await buildSimulationTestFlex(scenario, env);
    if (!sample) return null;
    const { flexMessage, step } = sample;
    // OA recipients do not have access to the administrator's simulation.
    const action = flexMessage.contents.footer?.contents[0]?.action;
    if (action?.uri) {
      action.label = "ดูระดับน้ำจริง";
      action.uri = new URL("/water", action.uri).href;
    }
    return { scenario, label: step.label, flexMessage, previewId: linePreviewId(flexMessage) };
  }

  const water = await getWater();
  const at = now();
  const measuredAt = Date.parse(water?.measuredAt);
  const expires = Math.min(Date.parse(water?.freshUntil), measuredAt + monitoringConfig(env).freshWaterSeconds * 1000);
  if (water?.stationId !== STATION_ID || !["popnix", "bma"].includes(water.source)
    || water.dataStatus !== "fresh" || water.isStale || water.online === false
    || water.unit !== "m" || water.verticalDatum !== "MSL"
    || !Number.isFinite(measuredAt) || measuredAt > at || !Number.isFinite(expires) || at >= expires
    || ![water.waterLevel, water.warningLevel, water.criticalLevel].every((n) => Number.isFinite(n) && n !== -99)
    || water.warningLevel >= water.criticalLevel) return null;

  const kind = waterStatus(water);
  if (!Object.hasOwn(labels, kind) || kind !== water.waterStatus) return null;
  const label = `${labels[kind]} · ${water.waterLevel.toFixed(2)} ${waterUnit(water.verticalDatum)} · ${formatAlertTime(measuredAt)}`;
  const flexMessage = buildLineFlex({
    kind, message: `${APP_NAME} · คลองบางบัว · ${label}`, publicBaseUrl: env.LINE_PUBLIC_BASE_URL,
    waterLevel: water.waterLevel, warningLevel: water.warningLevel, criticalLevel: water.criticalLevel,
    verticalDatum: water.verticalDatum,
    alertContext: {
      ...water, kind, measuredAt,
      thresholdLevel: kind === "critical" ? water.criticalLevel : water.warningLevel,
    },
  });
  const operationId = observationId(measuredAt);
  return {
    scenario, label, flexMessage, operationId, expires, source: water.source,
    previewId: linePreviewId(flexMessage, operationId),
  };
}
