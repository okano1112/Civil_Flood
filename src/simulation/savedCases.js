import { SENSOR_RANGE, STAGE_RANGE } from "./model.js";

const STORAGE_KEY = "flood-spu:simulation:saved-cases:v1";
const CASE_ID = /^[a-z0-9_-]{1,80}$/i;
const CONTROL_CHARACTER = /[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}]/u;
const FORMULA_PREFIX = /^[=+@-]/;
export const SAVED_CASE_LIMIT = 12;
export const SAVED_CASE_NAME_LIMIT = 80;

function validLevel(value, range) {
  return Number.isInteger(value) && value >= range.min && value <= range.max;
}

function normalizeName(value) {
  if (typeof value !== "string" || CONTROL_CHARACTER.test(value)) return null;
  const name = value.trim();
  // A spreadsheet can interpret a name beginning with these symbols as a formula.
  if (name.length > SAVED_CASE_NAME_LIMIT || FORMULA_PREFIX.test(name.normalize("NFKC").trimStart())) {
    return null;
  }
  return name;
}

function validatedCases(rows) {
  if (!Array.isArray(rows)) return [];
  const cases = new Map();
  for (const row of rows) {
    const name = normalizeName(row?.name);
    if (typeof row?.id === "string" && CASE_ID.test(row.id) && !cases.has(row.id) && name
      && validLevel(row.stageCm, STAGE_RANGE) && validLevel(row.sensorCm, SENSOR_RANGE)) {
      cases.set(row.id, { id: row.id, name, stageCm: row.stageCm, sensorCm: row.sensorCm });
    }
    if (cases.size === SAVED_CASE_LIMIT) break;
  }
  return [...cases.values()];
}

export function createSavedCase({ name = "", stageCm, sensorCm }) {
  if (!validLevel(stageCm, STAGE_RANGE) || !validLevel(sensorCm, SENSOR_RANGE)) {
    throw new RangeError("ระดับน้ำจำลองอยู่นอกช่วงที่กำหนด");
  }
  const label = normalizeName(name);
  if (label === null) {
    throw new RangeError(`ชื่อเคสต้องไม่เกิน ${SAVED_CASE_NAME_LIMIT} ตัวอักษรและห้ามใช้ตัวควบคุมหรือขึ้นต้นด้วย = + - @`);
  }
  // The ID only identifies a saved case in this browser.
  const id = globalThis.crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  return { id, name: label || `คลอง ${stageCm} ซม. / SPU ${sensorCm} ซม.`, stageCm, sensorCm };
}

export function readSavedCases(storage = globalThis.localStorage) {
  const value = storage.getItem(STORAGE_KEY);
  if (value === null) return [];
  try {
    return validatedCases(JSON.parse(value));
  } catch (error) {
    if (error instanceof SyntaxError) return [];
    throw error;
  }
}

export function writeSavedCases(cases, storage = globalThis.localStorage) {
  const validated = validatedCases(cases);
  if (!Array.isArray(cases) || cases.length !== validated.length) {
    throw new RangeError("รายการเคสจำลองไม่ถูกต้องหรือเกินจำนวนที่บันทึกได้");
  }
  storage.setItem(STORAGE_KEY, JSON.stringify(validated));
}

export function formatSavedCasesCsv(cases) {
  const rows = validatedCases(cases).map(({ name, stageCm, sensorCm }) =>
    `"${name.replaceAll('"', '""')}",${stageCm},${sensorCm}`);
  return ["name,canal_level_cm,campus_depth_cm", ...rows, ""].join("\r\n");
}
