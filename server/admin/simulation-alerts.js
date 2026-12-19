import { randomUUID } from "node:crypto";
import { buildDebugCard } from "../../simulation-test/debug-card.js";
import { bangBuaBand, isRisingAlert } from "../../src/lib/bangBua.js";

const initial = { enabled: false, revision: null, band: "normal", canalCm: null, last: null };
const conflict = [409, { error: "สถานะจำลองเปลี่ยนแล้ว โหลดใหม่ก่อนใช้ค่าอีกครั้ง" }];
const invalid = [400, { error: "ตรวจคำสั่งและค่าจำลองคลองบางบัวอีกครั้ง" }];

// Every commit needs the last server revision. Only one writer may claim a
// crossing, including in different browser tabs and different Vercel instances.
export async function simulationAlerts({ store, body, readOnly, available, baseUrl, send, now }) {
  if (!store) return [503, { error: "ยังไม่ได้เชื่อมพื้นที่เก็บสถานะแจ้งเตือนจำลอง" }];
  const { value, etag } = await store.read();
  const current = value ?? initial;
  if (typeof current.enabled !== "boolean" || !["normal", "warning", "critical"].includes(current.band)
    || (value && typeof current.revision !== "string")) throw new Error("Invalid alert state");
  if (readOnly) return [200, { ...current, available }];
  const op = body?.op;
  if (!["enable", "disable", "apply"].includes(op) || !Object.hasOwn(body, "revision")
    || Object.keys(body).length !== (op === "apply" ? 3 : 2)) return invalid;
  if (current.revision !== body.revision) return conflict;
  if (op !== "disable" && !available) return [403, { error: "ปิดการส่ง LINE ทดสอบอยู่" }];
  if (op !== "apply") {
    const enabled = op === "enable";
    if (enabled === current.enabled) return conflict;
    const next = { ...initial, enabled, revision: randomUUID(), last: current.last };
    if (!await store.write(next, etag)) return conflict;
    return [200, { ...next, available }];
  }
  if (!current.enabled) return [409, { error: "ยังไม่ได้เปิดแจ้งเตือนจากค่าจำลอง" }];
  const card = buildDebugCard(body.sample, baseUrl, current.band);
  if (!Number.isInteger(card?.canalCm)) return invalid;
  const band = bangBuaBand(card.canalCm, current.band);
  if (card.band !== band) return invalid;
  const alert = isRisingAlert(current.band, band);
  const revision = randomUUID();
  const next = { ...current, revision, band, canalCm: card.canalCm };
  if (alert) next.last = { band, at: now(), canalCm: card.canalCm, status: "pending" };
  if (!await store.write(next, etag)) return conflict;
  if (!alert) return [200, { ...next, available, triggered: false }];

  // This is the only outbound call. A receipt write failure must never replay it.
  const result = await send(card, revision);
  next.last.status = result.status;
  next.last.requestId = result.requestId ?? null;
  let recorded = false;
  try {
    const reserved = await store.read();
    if (reserved.value?.revision === revision) recorded = await store.write(next, reserved.etag);
  } catch { /* Keep the pending reservation if the receipt cannot be saved. */ }
  return [200, { ...next, available, triggered: true, recorded, error: result.error }];
}
