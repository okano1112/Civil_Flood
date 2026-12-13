import { setTimeout as wait } from "node:timers/promises";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { BMA_STATION_CODE, createBmaProvider } from "../server/providers/bma.js";
import { createPopnixProvider, STATION_ID } from "../server/providers/popnix.js";
import { monitoringConfig } from "../server/services/config.js";
import { retryDeadline } from "../server/services/sourceManager.js";
import { validateWater } from "../server/services/validation.js";

const INTERVAL_MS = 600_000;
const DEFAULT_TOLERANCE_METRES = 0.01;
const MAX_COORDINATE_DEVIATION = 0.0001;

function withinCoordinates(first, second) {
  return ["latitude", "longitude"].every((key) =>
    Number.isFinite(first[key]) && Number.isFinite(second[key])
      && Math.abs(first[key] - second[key]) <= MAX_COORDINATE_DEVIATION);
}

function distanceMetres(first, second) {
  if (!Number.isFinite(first) || !Number.isFinite(second)) return null;
  return Number(Math.abs(first - second).toFixed(9));
}

function compare(bma, popnix, definitionsConfirmed, toleranceMetres) {
  if (!bma.measurement || !popnix.measurement) return { status: "unavailable" };
  const direct = bma.measurement;
  const alternate = popnix.measurement;
  const stationMatches = direct.providerStationId === BMA_STATION_CODE
    && alternate.providerStationId === STATION_ID && withinCoordinates(direct, alternate);
  const unitsMatch = direct.unit === "m" && alternate.unit === "m";
  const datumsMatch = Boolean(direct.verticalDatum && direct.verticalDatum === alternate.verticalDatum);
  const timestampsMatch = direct.measuredAt === alternate.measuredAt;
  const conditions = { stationMatches, unitsMatch, datumsMatch, timestampsMatch, definitionsConfirmed };
  if (!Object.values(conditions).every(Boolean)) return { status: "not_comparable", ...conditions };

  const differenceMetres = distanceMetres(direct.waterLevel, alternate.waterLevel);
  return {
    status: differenceMetres <= toleranceMetres ? "within_tolerance" : "outside_tolerance",
    ...conditions, differenceMetres,
    warningDifferenceMetres: distanceMetres(direct.warningLevel, alternate.warningLevel),
    criticalDifferenceMetres: distanceMetres(direct.criticalLevel, alternate.criticalLevel),
    bedDifferenceMetres: distanceMetres(direct.bedLevel, alternate.bedLevel),
    bankDifferenceMetres: null,
    bankComparisonReason: "popnix_bank_side_unverified",
  };
}

export function createComparison({
  now = Date.now, providers = [createBmaProvider({ now }), createPopnixProvider({ now })],
  freshSeconds = 1200, definitionsConfirmed = false, toleranceMetres = DEFAULT_TOLERANCE_METRES,
} = {}) {
  if (!Number.isFinite(toleranceMetres) || toleranceMetres <= 0) throw new Error("Tolerance must be positive");
  const cooldown = new Map();

  async function read(provider) {
    const previous = cooldown.get(provider.id);
    if (previous?.until > now()) {
      return { status: previous.until === Infinity ? "blocked" : "cooldown",
        httpStatus: previous.httpStatus, retryAt: Number.isFinite(previous.until) ? new Date(previous.until).toISOString() : null };
    }
    const start = now();
    let result;
    try {
      result = await provider.fetchLatest();
      const measurement = validateWater(result, now(), STATION_ID, provider.id);
      const ageSeconds = Math.floor((now() - Date.parse(measurement.measuredAt)) / 1000);
      cooldown.delete(provider.id);
      return {
        status: result.upstreamStale || ageSeconds >= freshSeconds ? "stale" : "fresh",
        httpStatus: result.httpStatus ?? null,
        durationMs: result.durationMs ?? now() - start,
        cacheControl: result.cacheControl ?? null,
        ageSeconds, measurement,
      };
    } catch (error) {
      const failures = (previous?.failures ?? 0) + 1;
      const until = error.status === 403 ? Infinity : retryDeadline(error, now(), failures);
      const httpStatus = error.status ?? result?.httpStatus ?? null;
      cooldown.set(provider.id, { until, failures, httpStatus });
      return { status: until === Infinity ? "blocked" : "failed",
        reason: error.reason ?? "upstream_failure", httpStatus, durationMs: now() - start,
        retryAt: Number.isFinite(until) ? new Date(until).toISOString() : null };
    }
  }

  return async function sample() {
    const [bma, popnix] = await Promise.all(providers.map(read));
    return {
      type: "water_source_comparison", sampledAt: new Date(now()).toISOString(), stationId: STATION_ID,
      toleranceMetres, freshSeconds, bma, popnix, comparison: compare(bma, popnix, definitionsConfirmed, toleranceMetres),
    };
  };
}

async function main() {
  const { values } = parseArgs({ options: {
    hours: { type: "string" },
    "tolerance-metres": { type: "string" },
    "confirm-compatible-definitions": { type: "boolean", default: false },
  } });
  if (values.hours && !["24", "48", "72"].includes(values.hours)) throw new Error("Use --hours=24, 48 or 72");
  if (process.env.BMA_DIRECT_ENABLED !== "true") {
    throw new Error("Set BMA_DIRECT_ENABLED=true after confirming authorization to query BMA");
  }
  const freshSeconds = monitoringConfig(process.env).freshWaterSeconds;
  const sample = createComparison({
    freshSeconds,
    definitionsConfirmed: values["confirm-compatible-definitions"],
    toleranceMetres: Number(values["tolerance-metres"] ?? DEFAULT_TOLERANCE_METRES),
  });
  const counts = {};
  const comparableTimes = new Set();
  const startedAt = Date.now();
  const deadline = startedAt + Number(values.hours ?? 0) * 3_600_000;
  let stopReason = "study_duration_reached";
  do {
    const report = await sample();
    console.log(JSON.stringify(report));
    const status = report.comparison.status;
    counts[status] = (counts[status] ?? 0) + 1;
    if (status === "within_tolerance" || status === "outside_tolerance") {
      comparableTimes.add(report.bma.measurement.measuredAt);
    }
    if (report.bma.status === "blocked" || report.popnix.status === "blocked") {
      stopReason = "provider_forbidden";
      process.exitCode = 1;
      break;
    }
    if (!values.hours) {
      if (!report.bma.measurement || !report.popnix.measurement) process.exitCode = 1;
      return;
    }
    const remaining = deadline - Date.now();
    if (remaining > 0) await wait(Math.min(INTERVAL_MS, remaining));
  } while (Date.now() < deadline);
  if (values.hours) {
    console.log(JSON.stringify({
      type: "water_source_comparison_summary", stopReason, counts,
      uniqueComparableTimes: comparableTimes.size,
      startedAt: new Date(startedAt).toISOString(), finishedAt: new Date().toISOString(),
      intervalSeconds: INTERVAL_MS / 1000,
    }));
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
