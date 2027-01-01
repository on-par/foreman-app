import type { DatabaseSync } from "node:sqlite";
import {
  defaultTriageUiState,
  type Log,
  type ProfileId,
  type TriageUiState,
  type UiStateStore,
} from "@foreman-app/core";
import { ipcContract } from "../../shared/ipc";
import { answer } from "./answer";
import { transaction } from "./database";
import { readJson } from "./json";

const schema = ipcContract["uiState:get"].result;
const fields = schema.shape;
const isField = (key: string): key is keyof typeof fields =>
  Object.hasOwn(fields, key);

/** One row for each field, so one that no longer fits loses only itself. */
export function createUiStateStore(db: DatabaseSync, log: Log) {
  const select = db.prepare(
    "SELECT key, value FROM ui_state WHERE profile_id = ?",
  );
  const upsert = db.prepare(
    `INSERT INTO ui_state (profile_id, key, value) VALUES (?, ?, ?)
     ON CONFLICT (profile_id, key) DO UPDATE SET value = excluded.value`,
  );

  const get = (profileId: ProfileId) => {
    const saved = select.all(profileId).flatMap((row) => {
      const key = String(row.key);
      if (!isField(key)) return [];
      const value = readJson<unknown>(
        row.value,
        fields[key],
        log,
        `uiState.${key}`,
      );
      return value === null ? [] : [[key, value] as const];
    });
    return schema.parse({
      ...defaultTriageUiState,
      ...Object.fromEntries(saved),
    });
  };

  return {
    get: (profileId: ProfileId) => answer(() => get(profileId)),
    set: (profileId: ProfileId, patch: Partial<TriageUiState>) =>
      answer(() => {
        transaction(db, () => {
          for (const [key, value] of Object.entries(patch))
            if (value !== undefined)
              upsert.run(profileId, key, JSON.stringify(value));
        });
        return get(profileId);
      }),
  } satisfies UiStateStore;
}
