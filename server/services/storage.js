import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { randomUUID } from "node:crypto";

const HISTORY_LIMIT = 2_000;
const RETENTION_MS = 30 * 24 * 60 * 60 * 1000;

// Optional single-writer file store. Database implementations can supply the same
// methods. A VM should use a separate file for each collecting process.
export function createMonitoringStore(filename, { now = Date.now } = {}) {
  const file = resolve(filename);
  let initial;
  let queue = Promise.resolve();
  function load() {
    initial ??= readFile(file, "utf8").then((source) => {
      const state = JSON.parse(source);
      if (state.version !== 1 || !state.lastKnown || !state.health || !Array.isArray(state.observations)) {
        throw new Error("Invalid monitoring store");
      }
      return state;
    }, (error) => {
      if (error.code !== "ENOENT") throw error;
      return { version: 1, lastKnown: {}, health: {}, observations: [] };
    });
    return initial;
  }

  async function readLatest() {
    return { ...(await load()).lastKnown };
  }

  async function readHistory(stationId, since) {
    return (await load()).observations.filter((row) => row.stationId === stationId && Date.parse(row.measuredAt) >= since);
  }

  async function readProviderHealth() {
    return { ...(await load()).health };
  }

  function record(provider, { measurement, health } = {}) {
    const write = queue.then(async () => {
      const state = await load();
      state.health[provider] = health;
      if (measurement) {
        const previous = state.lastKnown[provider];
        if (!previous || Date.parse(measurement.measuredAt) >= Date.parse(previous.measuredAt)) {
          state.lastKnown[provider] = measurement;
        }
        state.observations = state.observations.filter((row) => Date.parse(row.measuredAt) > now() - RETENTION_MS);
        const { stationId, measuredAt } = measurement;
        const saved = state.observations.find((row) => row.stationId === stationId && row.measuredAt === measuredAt);
        if (saved) saved.readings[provider] = measurement;
        else state.observations.push({ stationId, measuredAt, readings: { [provider]: measurement } });
        state.observations = state.observations.slice(-HISTORY_LIMIT);
      }
      const temp = `${file}.${process.pid}.${randomUUID()}.tmp`;
      await mkdir(dirname(file), { recursive: true, mode: 0o700 });
      try {
        await writeFile(temp, JSON.stringify(state) + "\n", { mode: 0o600, flag: "wx" });
        await rename(temp, file);
      } finally {
        await rm(temp, { force: true });
      }
    });
    queue = write.catch(() => {});
    return write;
  }

  return { readLatest, readHistory, readProviderHealth, record };
}
