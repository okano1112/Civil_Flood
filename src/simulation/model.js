export const BANK_CM = 0;
export const STAGE_RANGE = { min: -40, max: 40, initial: -15 };
export const SENSOR_RANGE = { min: 0, max: 100, initial: 0 };

export function scenarioAt(stageCm) {
  const deltaCm = stageCm - BANK_CM;
  if (deltaCm > 0) return { label: "น้ำล้นขอบคลอง", tone: "warning", deltaCm, overflow: true };
  if (deltaCm === 0) return { label: "น้ำเสมอขอบคลอง", tone: "neutral", deltaCm, overflow: false };
  return { label: "น้ำต่ำกว่าขอบคลอง", tone: "normal", deltaCm, overflow: false };
}
