import { randomUUID } from "node:crypto";
import { mkdir, open, readFile, rename, unlink } from "node:fs/promises";
import { dirname, isAbsolute } from "node:path";

export function createAlertState() {
  return {
    version: 1,
    band: "normal",
    lastMeasuredAt: 0,
    notifiedWater: false,
    outageSince: null,
    outageNotified: false,
    lastSentAt: {},
    pending: { water: null, outage: null, daily: null },
    dailyReportDate: null,
    blockedUntil: 0,
    quota: { day: "", daily: 0, month: "", monthly: 0 },
    events: [],
  };
}

export function createFileAlertStore(filename, { dryRun = false } = {}) {
  if (!filename || !isAbsolute(filename)) return null;
  const path = dryRun ? `${filename}.dry-run` : filename;
  const directory = dirname(path);

  return {
    async load() {
      let raw;
      try {
        raw = await readFile(path, "utf8");
      } catch (error) {
        if (error.code === "ENOENT") return createAlertState();
        throw error;
      }
      const state = JSON.parse(raw);
      if (state?.version !== 1 || !state.pending || !state.quota || !state.lastSentAt
        || !Array.isArray(state.events) || !["normal", "warning", "critical"].includes(state.band)) {
        throw new Error("Invalid alert state file");
      }
      state.pending.daily ??= null;
      state.dailyReportDate ??= null;
      return state;
    },

    async save(state) {
      const temporary = `${path}.${randomUUID()}.tmp`;
      await mkdir(directory, { recursive: true, mode: 0o700 });
      try {
        const file = await open(temporary, "wx", 0o600);
        try {
          await file.writeFile(JSON.stringify(state) + "\n");
          await file.sync();
        } finally {
          await file.close();
        }
        await rename(temporary, path);
        const folder = await open(directory, "r");
        try {
          await folder.sync();
        } finally {
          await folder.close();
        }
      } finally {
        await unlink(temporary).catch((error) => {
          if (error.code !== "ENOENT") throw error;
        });
      }
    },
  };
}
