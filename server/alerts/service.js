import { randomInt, randomUUID } from "node:crypto";
import { APP_NAME, MONITORING } from "../../src/config.js";
import { bangBuaBand, usesBangBuaPolicy } from "../../src/lib/bangBua.js";
import { createLineSender, permitsLineDelivery } from "../line.js";
import { monitoringConfig } from "../services/config.js";
import { buildLineFlex } from "./flex-message.js";
import { formatAlertReason, formatAlertTime, formatDailyReport, waterSourceCredit, waterUnit } from "./messages.js";
import { createFileAlertStore } from "./store.js";

const MAX_ATTEMPTS = 3;
const MAX_EVENT_HISTORY = 200;
const INITIAL_RETRY_DELAY_MS = 30_000;
const RETRY_JITTER_MS = 5_000;
// LINE keeps a retry key for 24 hours, so retire outage events before then.
const OUTAGE_RETRY_WINDOW_MS = 24 * 60 * 60 * 1_000 - 60_000;
const BANGKOK_OFFSET_MS = 7 * 60 * 60 * 1_000;
const DEFAULT_DAILY_REPORT_MINUTE = 7 * 60;
const STATION_ID = String(MONITORING.primaryStationId);
const legacyAlertNames = {
  warning: "ระดับน้ำถึงเกณฑ์เตือนภัย",
  critical: "ระดับน้ำถึงเกณฑ์วิกฤต",
  recovery: "ระดับน้ำลดต่ำกว่าเกณฑ์เตือนภัย",
  outage: "ไม่มีข้อมูลระดับน้ำที่สดพอสำหรับประเมินสถานการณ์",
};
const alertNames = {
  warning: `ค่าที่วัดถึงเกณฑ์เตือนของ ${APP_NAME}`,
  critical: `ค่าที่วัดถึงเกณฑ์วิกฤตของ ${APP_NAME}`,
  recovery: `ค่าที่วัดลดต่ำกว่าเกณฑ์เตือนของ ${APP_NAME}`,
  outage: legacyAlertNames.outage,
};
function numberSetting(value, fallback, min, max) {
  if (!value?.trim()) return fallback;
  const number = Number(value);
  if (!Number.isFinite(number) || number < min || number > max) return fallback;
  return number;
}

export function alertIntervalMs(env = process.env) {
  return numberSetting(env.ALERT_INTERVAL_SECONDS, 120, 30, 3_600) * 1_000;
}

function dailyReportMinute(value) {
  const time = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value?.trim());
  if (!time) return DEFAULT_DAILY_REPORT_MINUTE;
  return Number(time[1]) * 60 + Number(time[2]);
}

function bangkokDay(now) {
  return new Date(now + BANGKOK_OFFSET_MS).toISOString().slice(0, 10);
}

function validateFreshMeasurement(measurement, now, maxAgeMs) {
  if (measurement?.dataStatus !== "fresh" || measurement.stationId !== STATION_ID || measurement.unit !== "m") {
    return null;
  }
  const observationTime = Date.parse(measurement.measuredAt);
  const ageMs = now - observationTime;
  if (!Number.isFinite(measurement.waterLevel) || !Number.isFinite(ageMs) || ageMs < 0 || ageMs >= maxAgeMs) {
    return null;
  }
  return { ...measurement, observationTime };
}

function classifyWaterBand(measurement, previousBand, hysteresis) {
  if (usesBangBuaPolicy(measurement)) {
    return bangBuaBand(measurement.waterLevel * 100, previousBand);
  }
  const { waterLevel, warningLevel, criticalLevel, verticalDatum } = measurement;
  const hasWarning = Number.isFinite(warningLevel);
  const hasCritical = Number.isFinite(criticalLevel);
  if (!verticalDatum || (hasWarning && hasCritical && warningLevel > criticalLevel)) return null;
  if (previousBand === "critical" && !hasCritical) return null;
  // To leave a band, water must fall below its threshold by the hysteresis margin.
  const criticalThreshold = previousBand === "critical" ? criticalLevel - hysteresis : criticalLevel;
  if (hasCritical && waterLevel >= criticalThreshold) return "critical";
  if (!hasWarning) return null;
  const warningThreshold = previousBand === "normal" ? warningLevel : warningLevel - hysteresis;
  if (waterLevel >= warningThreshold) return "warning";
  return "normal";
}

function createPendingEvent(kind, now, measurement = null) {
  const event = {
    kind, key: randomUUID(), createdAt: now, availableAt: now, attempts: 0,
    measuredAt: null, waterLevel: null, source: null,
  };
  if (measurement) updateEventMeasurement(event, measurement);
  return event;
}

function updateEventMeasurement(event, measurement) {
  const threshold = event.kind === "critical" ? measurement.criticalLevel : measurement.warningLevel;
  event.measuredAt = measurement.observationTime;
  event.waterLevel = measurement.waterLevel;
  event.source = measurement.source ?? null;
  event.warningLevel = measurement.warningLevel;
  event.criticalLevel = measurement.criticalLevel;
  event.bankLevel = measurement.bankLevel;
  event.leftBankLevel = measurement.leftBankLevel;
  event.rightBankLevel = measurement.rightBankLevel;
  event.bedLevel = measurement.bedLevel;
  event.thresholdLevel = Number.isFinite(threshold) ? threshold : null;
  event.verticalDatum = measurement.verticalDatum ?? null;
}

function updatePendingEvents(state, measurement, now, config) {
  if (!measurement || measurement.observationTime < state.lastMeasuredAt) {
    state.outageSince ??= now;
    const outageMs = now - state.outageSince;
    const outageAlreadyQueued = state.outageNotified || Boolean(state.pending.outage);
    if (config.notifyOutage && !outageAlreadyQueued && outageMs >= config.outageAfterMs) {
      state.pending.outage = createPendingEvent("outage", now);
      state.outageNotified = true;
    }
    return "outage";
  }

  state.outageSince = null;
  state.outageNotified = false;
  state.pending.outage = null;

  const previousBand = state.band;
  const band = classifyWaterBand(measurement, previousBand, config.hysteresis);
  if (measurement.observationTime === state.lastMeasuredAt) return band === previousBand ? "water" : null;
  state.lastMeasuredAt = measurement.observationTime;
  if (!band) return null;

  if (band === previousBand) {
    const pending = state.pending.water;
    // A queued event can use a newer reading until the first send attempt fixes its message.
    if (pending?.attempts === 0) updateEventMeasurement(pending, measurement);
    return "water";
  }

  state.band = band;
  state.pending.water = null;
  if (band === "normal") {
    if (config.notifyRecovery && state.notifiedWater) {
      state.pending.water = createPendingEvent("recovery", now, measurement);
    }
    state.notifiedWater = false;
  } else if (band === "critical" || previousBand === "normal") {
    state.pending.water = createPendingEvent(band, now, measurement);
  }
  return "water";
}

function getDueDailyEvent(state, now, dueMinute) {
  const bangkok = new Date(now + BANGKOK_OFFSET_MS);
  const minute = bangkok.getUTCHours() * 60 + bangkok.getUTCMinutes();
  if (minute < dueMinute) return null;
  if (state.pending.daily) return state.pending.daily;

  const reportDate = bangkokDay(now);
  // Remember today's event even after its last attempt, including terminal failures.
  if (state.dailyReportDate && state.dailyReportDate >= reportDate) return null;
  const event = { ...createPendingEvent("daily", now), reportDate };
  state.dailyReportDate = reportDate;
  state.pending.daily = event;
  return event;
}

function readRetryAfterDeadline(value, now) {
  if (!value) return 0;
  const result = /^\d+$/.test(value.trim()) ? now + Number(value) * 1_000 : Date.parse(value);
  return Number.isFinite(result) ? result : 0;
}

function formatPendingMessage(event) {
  // Older state files may carry a retry key without a saved message. Recreate the original text.
  const legacy = event.attempts > 0;
  const names = legacy ? legacyAlertNames : alertNames;
  const brand = legacy ? "Flood SPU" : APP_NAME;
  const heading = `${brand} · คลองบางบัว\n${names[event.kind]}`;
  if (event.measuredAt === null) return `${heading}\nตรวจสอบแหล่งข้อมูลและระบบติดตาม`;
  const level = legacy ? event.waterLevel : event.waterLevel.toFixed(2);
  const unit = waterUnit(legacy ? null : event.verticalDatum);
  const observation = `${heading}\nระดับน้ำ ${level} ${unit}\n${formatAlertTime(event.measuredAt)}`;
  if (legacy) return observation;
  const lines = [observation];
  const reason = formatAlertReason(event);
  if (reason) lines.push(reason);
  lines.push(waterSourceCredit(event.source));
  return lines.join("\n");
}

function reserveMessageQuota(quota, event, now, config) {
  const day = bangkokDay(now);
  const month = day.slice(0, 7);
  if (quota.day !== day) {
    quota.day = day;
    quota.daily = 0;
  }
  if (quota.month !== month) {
    quota.month = month;
    quota.monthly = 0;
  }

  // Retrying an event does not reserve another message in the same day or month.
  const needsDailyReservation = event.reservedDay !== day;
  const needsMonthlyReservation = event.reservedMonth !== month;
  if (needsDailyReservation && quota.daily >= config.maxDaily) return false;
  if (needsMonthlyReservation && quota.monthly >= config.maxMonthly) return false;
  if (needsDailyReservation) quota.daily += 1;
  if (needsMonthlyReservation) quota.monthly += 1;
  event.reservedDay = day;
  event.reservedMonth = month;
  return true;
}

export function createAlertService({
  getWater,
  getForecast,
  env = process.env,
  store,
  requestLine,
  now = Date.now,
  log = (entry) => console.info(JSON.stringify(entry)),
} = {}) {
  if (env.ALERTS_ENABLED !== "true" || !getWater) return null;
  const dryRun = !permitsLineDelivery(env);
  const delivery = env.LINE_DELIVERY_MODE?.trim() || "push";
  if (!dryRun && delivery === "broadcast" && env.ADMIN_REQUIRE_LOGIN === "true") return null;
  const config = {
    maxWaterAgeMs: monitoringConfig(env).freshWaterSeconds * 1_000,
    cooldownMs: numberSetting(env.ALERT_COOLDOWN_SECONDS, 900, 0, 86_400) * 1_000,
    hysteresis: numberSetting(env.ALERT_HYSTERESIS_METRES, 0.03, 0, 1),
    maxDaily: Math.trunc(numberSetting(env.ALERT_MAX_MESSAGES_PER_DAY, 10, 1, 1_000)),
    maxMonthly: Math.trunc(numberSetting(env.ALERT_MAX_MESSAGES_PER_MONTH, 100, 1, 10_000)),
    notifyOutage: env.ALERT_OUTAGE_ENABLED === "true",
    outageAfterMs: numberSetting(env.ALERT_OUTAGE_SECONDS, 1_200, 60, 86_400) * 1_000,
    notifyRecovery: env.ALERT_RECOVERY_ENABLED === "true",
    dailyReportMinute: env.ALERT_DAILY_REPORT_ENABLED === "true" ? dailyReportMinute(env.ALERT_DAILY_REPORT_TIME) : null,
  };
  const storage = store ?? createFileAlertStore(env.ALERT_STATE_PATH, { dryRun });
  const sendLine = createLineSender(env, { requestLine, timeoutMs: 4_000, dryRun, delivery });
  if (!storage || !sendLine) return null;

  function recordEvent(state, event, status, date, reason = null) {
    const entry = {
      event: "line-alert", kind: event.kind, id: event.key, status,
      at: new Date(date).toISOString(), attempts: event.attempts, reason,
    };
    if (event.kind === "daily") entry.reportDate = event.reportDate;
    state.events.push(entry);
    if (state.events.length > MAX_EVENT_HISTORY) state.events.shift();
    log(entry);
  }

  function applyLineResult(state, pendingSlot, event, result, finishedAt) {
    if (result.kind === "accepted" || result.kind === "dry-run") {
      state.pending[pendingSlot] = null;
      state.lastSentAt[event.kind] = finishedAt;
      if (event.kind === "warning" || event.kind === "critical") state.notifiedWater = true;
      recordEvent(state, event, result.kind, finishedAt, result.duplicate ? "previously-accepted" : null);
      return result.kind;
    }

    const httpStatus = result.status;
    const canRetry = result.kind !== "rejected" || httpStatus === 429 || httpStatus >= 500;
    let reason = httpStatus ? `http-${httpStatus}` : result.kind;
    event.availableAt = Math.max(event.availableAt, readRetryAfterDeadline(result.retryAfter, finishedAt));
    if (httpStatus === 429) state.blockedUntil = event.availableAt;
    if (result.monthlyQuota) {
      reason = "line-monthly-quota";
      const bangkok = new Date(finishedAt + BANGKOK_OFFSET_MS);
      const nextMonth = Date.UTC(bangkok.getUTCFullYear(), bangkok.getUTCMonth() + 1, 1) - BANGKOK_OFFSET_MS;
      state.blockedUntil = Math.max(state.blockedUntil, nextMonth);
    }

    if (canRetry && !result.monthlyQuota && event.attempts < MAX_ATTEMPTS) {
      recordEvent(state, event, "retry", finishedAt, reason);
      return "retry";
    }
    state.pending[pendingSlot] = null;
    recordEvent(state, event, "failed", finishedAt, reason);
    return "failed";
  }

  function expireDailyEvent(state, event, checkedAt) {
    state.pending.daily = null;
    recordEvent(state, event, "failed", checkedAt, "expired");
  }

  function deliveryMessage(event, message, measurement) {
    // Retries of older events may have only text inputs. Keep their wire format as text.
    if (env.LINE_MESSAGE_FORMAT !== "flex" || event.attempts > 0) return message;
    const compatible = measurement?.verticalDatum ? measurement : null;
    return buildLineFlex({
      message, kind: event.kind, publicBaseUrl: env.LINE_PUBLIC_BASE_URL,
      waterLevel: compatible?.waterLevel,
      warningLevel: compatible?.warningLevel,
      criticalLevel: compatible?.criticalLevel,
      verticalDatum: compatible?.verticalDatum,
      alertContext: compatible,
    });
  }

  async function buildDailyMessage(water, event) {
    let forecast = null;
    try {
      forecast = (await getForecast?.(event.reportDate)) ?? null;
    } catch {
      // The water report remains useful when the optional forecast is unavailable.
    }
    const at = now();
    const message = formatDailyReport({ water, forecast, at });
    const freshUntil = Date.parse(water?.freshUntil);
    const fresh = !Number.isFinite(freshUntil) || at < freshUntil;
    const measurement = fresh ? validateFreshMeasurement(water, at, config.maxWaterAgeMs) : null;
    return deliveryMessage(event, message, measurement);
  }

  async function runCheck() {
    const state = await storage.load();
    const savedState = JSON.stringify(state);
    let water;
    try {
      water = await getWater();
    } catch {
      water = null;
    }

    const checkedAt = now();
    const measurement = validateFreshMeasurement(water, checkedAt, config.maxWaterAgeMs);
    let pendingSlot = updatePendingEvents(state, measurement, checkedAt, config);
    let event = pendingSlot ? state.pending[pendingSlot] : null;
    const pendingDaily = state.pending.daily;
    if (pendingDaily && bangkokDay(checkedAt) !== pendingDaily.reportDate) expireDailyEvent(state, pendingDaily, checkedAt);
    // A scheduled report uses an otherwise idle check, after water and outage events.
    if (!event && config.dailyReportMinute !== null) {
      event = getDueDailyEvent(state, checkedAt, config.dailyReportMinute);
      if (event) pendingSlot = "daily";
    }

    async function finish(status) {
      if (JSON.stringify(state) !== savedState) await storage.save(state);
      const report = { status, band: state.band };
      if (event) report.event = event.kind;
      return report;
    }

    if (!event) return finish(pendingSlot === "water" ? "idle" : "no-eligible-observation");
    const eventAgeMs = checkedAt - (event.measuredAt ?? event.createdAt);
    const maxEventAgeMs = event.measuredAt === null ? OUTAGE_RETRY_WINDOW_MS : config.maxWaterAgeMs;
    const expired = eventAgeMs >= maxEventAgeMs;
    if (expired || event.attempts >= MAX_ATTEMPTS) {
      state.pending[pendingSlot] = null;
      recordEvent(state, event, "failed", checkedAt, expired ? "expired" : "attempt-limit");
      return finish("failed");
    }
    if (event.attempts > 0 && (event.delivery ?? "push") !== delivery) {
      state.pending[pendingSlot] = null;
      recordEvent(state, event, "failed", checkedAt, "delivery-mode-changed");
      return finish("failed");
    }

    const lastSentAt = state.lastSentAt[event.kind];
    if (event.kind !== "daily" && lastSentAt !== undefined && checkedAt - lastSentAt < config.cooldownMs) {
      return finish("cooldown");
    }
    if (checkedAt < Math.max(event.availableAt, state.blockedUntil)) return finish("backoff");
    if (!reserveMessageQuota(state.quota, event, checkedAt, config)) {
      if (!event.quotaLogged) {
        event.quotaLogged = true;
        recordEvent(state, event, "quota", checkedAt, "local-quota");
      }
      return finish("quota");
    }

    event.message ??= event.kind === "daily"
      ? await buildDailyMessage(water, event)
      : deliveryMessage(event, formatPendingMessage(event), event);
    const attemptAt = event.kind === "daily" ? now() : checkedAt;
    if (event.kind === "daily" && bangkokDay(attemptAt) !== event.reportDate) {
      expireDailyEvent(state, event, attemptAt);
      return finish("failed");
    }
    event.delivery = delivery;
    event.attempts += 1;
    const retryDelayMs = INITIAL_RETRY_DELAY_MS * 2 ** (event.attempts - 1);
    event.availableAt = attemptAt + retryDelayMs + randomInt(RETRY_JITTER_MS + 1);
    // A restart can retry the same message, key and delivery mode.
    await storage.save(state);
    if (event.kind === "daily") {
      const sendAt = now();
      if (bangkokDay(sendAt) !== event.reportDate) {
        expireDailyEvent(state, event, sendAt);
        return finish("failed");
      }
    }
    const result = await sendLine(event.message, event.key);
    const status = applyLineResult(state, pendingSlot, event, result, now());
    return finish(status);
  }

  let checking = false;
  return {
    async check() {
      if (checking) return { status: "busy" };
      checking = true;
      try {
        return await runCheck();
      } finally {
        checking = false;
      }
    },
  };
}
