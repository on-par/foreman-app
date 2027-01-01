import type { DatabaseSync } from "node:sqlite";
import type { Log, ProfileId, TriageSnapshot } from "@foreman-app/core";
import { ipcContract } from "../../shared/ipc";
import { readJson } from "./json";

export type PrCache = ReturnType<typeof createPrCache>;

const snapshot = ipcContract["triage:get"].result;

/** The last list of each profile, so a launch or a switch can show it at once. */
export function createPrCache(db: DatabaseSync, log: Log) {
  const select = db.prepare("SELECT value FROM pr_cache WHERE profile_id = ?");
  const upsert = db.prepare(
    `INSERT INTO pr_cache (profile_id, value) VALUES (?, ?)
     ON CONFLICT (profile_id) DO UPDATE SET value = excluded.value`,
  );
  const drop = db.prepare("DELETE FROM pr_cache WHERE profile_id = ?");
  return {
    /** Null when there is none, or an older version of the app wrote it. */
    get: (profileId: ProfileId): TriageSnapshot | null => {
      const row = select.get(profileId);
      return row ? readJson(row.value, snapshot, log, "prCache.read") : null;
    },
    set: (profileId: ProfileId, value: TriageSnapshot): void => {
      upsert.run(profileId, JSON.stringify(value));
    },
    clear: (profileId: ProfileId): void => {
      drop.run(profileId);
    },
  };
}
