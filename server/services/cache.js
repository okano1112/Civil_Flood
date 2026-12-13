// Process-local cache. A shared implementation also needs a distributed single-flight lock.
export function createCache({ maxEntries = 64, now = Date.now } = {}) {
  const entries = new Map();
  const inFlight = new Map();
  const stats = { hit: 0, miss: 0, joined: 0 };

  return {
    get(key) {
      const entry = entries.get(key);
      if (entry?.expiresAt > now()) {
        stats.hit++;
        return entry.value;
      }
      entries.delete(key);
      stats.miss++;
    },
    set(key, value, expiresAt) {
      if (expiresAt <= now()) return;
      entries.delete(key);
      if (entries.size >= maxEntries) entries.delete(entries.keys().next().value);
      entries.set(key, { value, expiresAt });
    },
    delete(key) {
      entries.delete(key);
    },
    singleFlight(key, load) {
      if (inFlight.has(key)) {
        stats.joined++;
        return inFlight.get(key);
      }
      const pending = Promise.resolve().then(load).finally(() => inFlight.delete(key));
      inFlight.set(key, pending);
      return pending;
    },
    status() {
      for (const [key, { expiresAt }] of entries) {
        if (expiresAt <= now()) entries.delete(key);
      }
      return { ...stats, entries: entries.size, inFlight: inFlight.size };
    },
  };
}
