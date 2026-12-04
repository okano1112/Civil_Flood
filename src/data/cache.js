const CACHE_PREFIX = "flood-spu:popnix:v1:";

export function readLastKnown(key) {
  try {
    const record = JSON.parse(localStorage.getItem(CACHE_PREFIX + key));
    if (Number.isFinite(record?.receivedAt) && record.receivedAt > 0 && record.value) {
      return { ...record, restored: true };
    }
  } catch {
    // Monitoring still works when the browser blocks local storage.
  }
  return undefined;
}

export function storeLastKnown(key, record, canPersist) {
  try {
    if (canPersist) localStorage.setItem(CACHE_PREFIX + key, JSON.stringify(record));
    else localStorage.removeItem(CACHE_PREFIX + key);
  } catch {
    // TanStack Query retains the data in memory for the current session.
  }
}
