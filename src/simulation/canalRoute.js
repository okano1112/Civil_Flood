import { DEMO_BANK_CM, LEVEL_RANGE, stationLevels } from "./campusFlood.js";
import { EXIT_GATE, EXIT_RISE_MM, FRONT_GATE, GATE_RISE_MM, MAX_STREET_MM } from "./campusSurvey.js";
import { STAGE_RANGE } from "./model.js";

const inRange = cm => cm >= LEVEL_RANGE.min * 100 && cm <= LEVEL_RANGE.max * 100;

// Take only values used by this run. Never write synthetic readings back to the dashboard.
export function canalSample(station) {
  const levels = stationLevels(station);
  if (!levels || !inRange(levels.waterCm) || !inRange(levels.bankCm)) return null;
  return { waterCm: levels.waterCm, bankCm: levels.bankCm, measuredAt: station.measuredAt };
}

export function withStage(input, stage, source = "test") {
  // A relative example must remain editable even at the input range limits.
  const reference = inRange(input.bankCm + stage) ? input : { bankCm: DEMO_BANK_CM, measuredAt: null };
  return { ...input, bankCm: reference.bankCm, measuredAt: reference.measuredAt,
    waterCm: reference.bankCm + stage, roadMm: null, source };
}

export function initialInput(sample, linkStage = null) {
  const input = {
    ...sample, bankCm: sample?.bankCm ?? DEMO_BANK_CM,
    riseMm: GATE_RISE_MM, exitRiseMm: EXIT_RISE_MM, roadMm: null,
    source: "station", animate: false,
  };
  if (linkStage !== null) return withStage(input, linkStage, "link");
  return sample ? input : withStage(input, STAGE_RANGE.initial, "example");
}

const fraction = value => Math.max(0, Math.min(1, value));

// Keep the dashboard's canal reading fixed. Only excess depth above its bank is
// used for the 1:1 demonstration, never absolute MSL or the river level.
export function canalRoute(input) {
  const { waterCm, bankCm, roadMm, riseMm, exitRiseMm } = input;
  const direct = roadMm != null;
  const excessMm = Math.max(0, waterCm - bankCm) * 10;
  const targetMm = roadMm ?? Math.min(excessMm, MAX_STREET_MM);
  const crestMm = FRONT_GATE.roadMm + riseMm;
  const exitCrestMm = EXIT_GATE.roadMm + exitRiseMm;
  const firstCrest = Math.min(crestMm, exitCrestMm) - FRONT_GATE.roadMm;

  // Playback timings only. Finish the road frontage before any gate can spill.
  const frontMm = Math.max(1, Math.min(firstCrest, targetMm * 0.45));
  const roadMs = targetMm > 0 ? 4600 : 0;
  const spreadMs = targetMm > firstCrest ? 6100 : 0;
  const duration = roadMs + spreadMs;

  function frame(progress) {
    const elapsed = fraction(progress) * duration;
    const streetDepthMm = roadMs ? Math.round(targetMm * fraction(elapsed / roadMs)) : 0;
    const roadProgress = fraction(streetDepthMm / frontMm);
    const campusProgress = spreadMs ? fraction((elapsed - roadMs) / spreadMs) : 0;
    return { streetDepthMm, roadProgress, campusProgress };
  }

  return { direct, targetMm, capped: !direct && excessMm > MAX_STREET_MM,
    crestMm, exitCrestMm, duration, frame };
}
