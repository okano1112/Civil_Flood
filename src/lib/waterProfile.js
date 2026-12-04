import { isNumber } from "./format.js";

const REFERENCE_KINDS = ["bank", "warning", "critical", "bed"];
const TICK_STEPS = [1, 2, 2.5, 5, 10];

function extremeScale(low, high) {
  const magnitude = Math.max(-low, high);
  const min = low < 0 ? -magnitude : 0;
  const max = high > 0 ? magnitude : 0;
  const ticks = [min, min / 2, 0, max / 2, max].filter((value, index, values) => index === 0 || value !== values[index - 1]);
  return { min, max, ticks };
}

function makeScale(values) {
  const low = Math.min(...values);
  const high = Math.max(...values);
  const magnitude = Math.max(Math.abs(low), Math.abs(high));
  const padding = Math.max((high - low) * 0.08, 0.1, magnitude * (16 * Number.EPSILON));
  const lower = low - padding;
  const upper = high + padding;
  const interval = (upper - lower) / 6;
  if (!Number.isFinite(interval)) return extremeScale(low, high);

  const power = 10 ** Math.floor(Math.log10(interval));
  const step = power * (TICK_STEPS.find((size) => size >= interval / power) ?? 10);
  const start = Math.floor(lower / step);
  const end = Math.ceil(upper / step);
  const min = start * step || 0;
  const max = end * step || 0;
  if (!Number.isFinite(min) || !Number.isFinite(max)) return extremeScale(low, high);

  const ticks = Array.from({ length: end - start + 1 }, (_, index) => (start + index) * step || 0);
  return { min, max, ticks };
}

function compareWithBank(waterLevel, bank) {
  if (!isNumber(bank)) return null;
  const difference = waterLevel - bank;
  if (!isNumber(difference)) return null;
  const distance = Number(Math.abs(difference).toFixed(2));
  const kind = distance === 0 ? "level" : difference < 0 ? "below" : "above";
  return { kind, distance };
}

export function buildWaterProfile(station) {
  const waterLevel = station?.waterLevel;
  if (!isNumber(waterLevel)) return null;

  const kindsByValue = new Map();
  for (const kind of REFERENCE_KINDS) {
    const value = station[kind];
    if (!isNumber(value)) continue;
    if (!kindsByValue.has(value)) kindsByValue.set(value, []);
    kindsByValue.get(value).push(kind);
  }

  const references = [...kindsByValue]
    .map(([value, kinds]) => ({ value, kinds }))
    .sort((a, b) => b.value - a.value);

  return {
    waterLevel,
    bankComparison: compareWithBank(waterLevel, station.bank),
    references,
    scale: makeScale([waterLevel, ...kindsByValue.keys()]),
  };
}
