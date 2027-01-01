import type { DatabaseSync } from "node:sqlite";
import type { Log } from "@foreman-app/core";
import type { z } from "zod";
import { readJson } from "./json";

export type Settings = ReturnType<typeof createSettings>;

/** The app's own settings, which belong to no profile. Never a secret. */
export function createSettings(db: DatabaseSync, log: Log) {
  const select = db.prepare("SELECT value FROM settings WHERE key = ?");
  const upsert = db.prepare(
    `INSERT INTO settings (key, value) VALUES (?, ?)
     ON CONFLICT (key) DO UPDATE SET value = excluded.value`,
  );
  return {
    /** Null when it is not set, or no longer fits the schema. */
    get<T>(key: string, schema: z.ZodType<T>): T | null {
      const row = select.get(key);
      return row ? readJson(row.value, schema, log, `settings.${key}`) : null;
    },
    set(key: string, value: unknown): void {
      upsert.run(key, JSON.stringify(value));
    },
  };
}
