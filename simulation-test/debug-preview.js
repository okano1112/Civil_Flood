import { createHmac, timingSafeEqual } from "node:crypto";
import { linePreviewId } from "../server/line.js";
import { buildDebugCard } from "./debug-card.js";

const PREVIEW_MS = 10 * 60_000;

function sign(token, previewId, expires) {
  return createHmac("sha256", token).update(`bimclub:debug-preview:v1:${previewId}:${expires}`).digest("base64url");
}

// Keep the digest stable for retries after a refresh. The short-lived proof
// authorizes only the exact preview, never an account, role or destination.
export function debugPreview(sample, env, now) {
  const card = buildDebugCard(sample, env.LINE_PUBLIC_BASE_URL);
  if (!card) return null;
  const previewId = linePreviewId(card.flexMessage);
  const token = env.LINE_CHANNEL_ACCESS_TOKEN?.trim();
  const expires = now() + PREVIEW_MS;
  const proof = token ? `${expires}.${sign(token, previewId, expires)}` : null;
  return { ...card, previewId, expires, proof };
}

export function confirmedDebugPreview(card, env, headers, now) {
  const token = env.LINE_CHANNEL_ACCESS_TOKEN?.trim();
  const proof = headers["x-bimclub-debug"];
  if (!token || !card || typeof proof !== "string" || headers["x-bimclub-preview"] !== card.previewId) return false;
  const [, time, signature] = /^(\d{1,15})\.([A-Za-z0-9_-]{43})$/.exec(proof) ?? [];
  const expires = Number(time);
  if (!signature || expires <= now() || expires > card.expires) return false;
  if (!timingSafeEqual(Buffer.from(signature), Buffer.from(sign(token, card.previewId, expires)))) return false;
  card.expires = expires;
  return true;
}
