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

// Storyboard timings in milliseconds, not travel times. Only the *difference*
// above the bank is used for the 1:1 demo, never the absolute MSL elevation.
export function canalRoute(input) {
  const { waterCm, bankCm, roadMm, riseMm, exitRiseMm } = input;
  const direct = roadMm != null;
  const excessMm = Math.max(0, waterCm - bankCm) * 10;
  const targetMm = roadMm ?? Math.min(excessMm, MAX_STREET_MM);
  const crestMm = FRONT_GATE.roadMm + riseMm;
  const exitCrestMm = EXIT_GATE.roadMm + exitRiseMm;
  const firstCrest = Math.min(crestMm, exitCrestMm) - FRONT_GATE.roadMm;
  const spills = targetMm > firstCrest;
  const canalMs = direct ? 0 : targetMm ? 3900 : 2800;
  const bankMs = targetMm ? 2100 : canalMs;
  const roadMs = targetMm ? 4600 : 0;
  const spreadMs = spills ? 6100 : 0;
  const duration = canalMs + roadMs + spreadMs;
  const frontMm = Math.max(1, Math.min(firstCrest, targetMm * 0.45));
  // Manual stepping pauses on the first wet millimetre over each crest.
  // Use the actual configured order, including coincident and unreachable gates.
  const stops = new Set([0, 1]);
  if (targetMm) {
    if (!direct) {
      stops.add(bankMs / duration);
      stops.add(canalMs / duration);
    }
    const depths = [Math.ceil(frontMm), crestMm - FRONT_GATE.roadMm + 1, exitCrestMm - FRONT_GATE.roadMm + 1];
    for (const mm of depths) {
      if (mm <= targetMm) stops.add((canalMs + roadMs * mm / targetMm) / duration);
    }
  }
  const checkpoints = [...stops].sort((a, b) => a - b);

  function frame(progress) {
    const time = fraction(progress) * duration;
    const startCm = Math.max(LEVEL_RANGE.min * 100, Math.min(waterCm, bankCm) - 15);
    const level = time >= canalMs ? waterCm : time < bankMs
      ? startCm + (Math.min(bankCm, waterCm) - startCm) * time / bankMs
      : bankCm + (waterCm - bankCm) * (time - bankMs) / (canalMs - bankMs);
    const fill = roadMs ? fraction((time - canalMs) / roadMs) : 0;
    const streetDepthMm = Math.round(targetMm * fill);
    // The visible front must have reached both gates before either can overflow.
    const roadProgress = fraction(streetDepthMm / frontMm);
    const campusProgress = spills ? fraction((time - canalMs - roadMs) / spreadMs) : 0;
    return { waterCm: direct ? null : Math.round(level), streetDepthMm, roadProgress, campusProgress };
  }
  return { direct, targetMm, capped: !direct && excessMm > MAX_STREET_MM,
    crestMm, exitCrestMm, duration, checkpoints, frame };
}
