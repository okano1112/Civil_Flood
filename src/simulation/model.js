export const BANK_CM = 0;
export const STAGE_RANGE = { min: -40, max: 40, initial: -15 };
export const SENSOR_RANGE = { min: 0, max: 100, initial: 0 };
export const STAGE_PRESETS = [
  { value: STAGE_RANGE.initial, label: "ต่ำกว่าขอบ" },
  { value: BANK_CM, label: "เสมอขอบ" },
  { value: 15, label: "น้ำล้นขอบ" },
];

export function simulationStartStage(value) {
  if (typeof value !== "string" || !/^-?\d+$/.test(value)) return STAGE_RANGE.initial;
  const stage = Number(value);
  if (stage < STAGE_RANGE.min || stage > STAGE_RANGE.max) return STAGE_RANGE.initial;
  return stage;
}

export function scenarioAt(stageCm) {
  if (!Number.isInteger(stageCm) || stageCm < STAGE_RANGE.min || stageCm > STAGE_RANGE.max) {
    throw new RangeError("Stage must be an integer within the simulation range");
  }
  const deltaCm = stageCm - BANK_CM;
  if (deltaCm > 0) return { label: "น้ำล้นขอบคลอง", tone: "warning", deltaCm, overflow: true };
  if (deltaCm === 0) return { label: "น้ำเสมอขอบคลอง", tone: "neutral", deltaCm, overflow: false };
  return { label: "น้ำต่ำกว่าขอบคลอง", tone: "normal", deltaCm, overflow: false };
}
