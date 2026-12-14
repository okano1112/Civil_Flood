// Keep only the operation, never credentials, identities or card contents.
// Leave a margin before LINE's 24-hour retry window closes.
const WINDOW_MS = 23 * 60 * 60 * 1000;

export function readAttempt(storage, slot, previewId, now = Date.now()) {
  const raw = storage.getItem(slot);
  if (!raw) return null;
  const attempt = JSON.parse(raw);
  if (attempt.previewId !== previewId) return null;
  if (!Number.isSafeInteger(attempt.startedAt) || now < attempt.startedAt || now - attempt.startedAt >= WINDOW_MS) {
    return { ...attempt, state: "expired" };
  }
  return attempt;
}

export function beginAttempt(storage, slot, previewId, operationId, now = Date.now()) {
  const previous = readAttempt(storage, slot, previewId, now);
  if (previous) return previous;
  const attempt = { previewId, key: operationId ?? crypto.randomUUID(), startedAt: now, state: "pending" };
  storage.setItem(slot, JSON.stringify(attempt));
  return attempt;
}

export function acceptAttempt(storage, slot, attempt, historyPending, requestId) {
  storage.setItem(slot, JSON.stringify({ ...attempt, state: "accepted", historyPending, requestId }));
}
