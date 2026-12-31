import type { DatabaseSync } from "node:sqlite";
import type {
  Log,
  Profile,
  ProfileMappings,
  ProfileStore,
} from "@foreman-app/core";
import { z } from "zod";
import { answer } from "./answer";
import { transaction } from "./database";
import { readJson } from "./json";
import type { Settings } from "./settings";

const ACTIVE = "activeProfile";
const MAPPINGS = "profileMappings";

const row = z.object({
  id: z.string(),
  name: z.string(),
  provider: z.literal("github"),
  host: z.string(),
  config_dir: z.string(),
  login: z.string().nullable(),
  harness_logins: z.string(),
  default_harness: z.string().nullable(),
});
const harnessLogins = z.record(z.string(), z.object({ configDir: z.string() }));
const ids = z.record(z.string(), z.string());
const mappingsSchema: z.ZodType<ProfileMappings> = z.object({
  repos: ids,
  owners: ids,
});

export function createProfileStore(
  db: DatabaseSync,
  settings: Settings,
  log: Log,
): ProfileStore {
  const select = db.prepare("SELECT * FROM profiles ORDER BY rowid");
  // Not REPLACE, which would delete the row and everything that refers to it.
  const upsert = db.prepare(
    `INSERT INTO profiles
       (id, name, provider, host, config_dir, login, harness_logins, default_harness)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT (id) DO UPDATE SET
       name = excluded.name, provider = excluded.provider,
       host = excluded.host, config_dir = excluded.config_dir,
       login = excluded.login, harness_logins = excluded.harness_logins,
       default_harness = excluded.default_harness`,
  );
  const drop = db.prepare("DELETE FROM profiles WHERE id = ?");

  const toProfile = (value: unknown): Profile => {
    const found = row.parse(value);
    return {
      id: found.id,
      name: found.name,
      hostAccount: {
        provider: found.provider,
        host: found.host,
        configDir: found.config_dir,
        login: found.login ?? undefined,
      },
      harnessLogins:
        readJson(found.harness_logins, harnessLogins, log, "profiles.logins") ??
        {},
      defaultHarness: found.default_harness ?? undefined,
    };
  };
  const activeId = () => settings.get(ACTIVE, z.string().nullable());
  const mappings = () =>
    settings.get(MAPPINGS, mappingsSchema) ?? { repos: {}, owners: {} };

  return {
    list: () => answer(() => select.all().map(toProfile)),
    save: ({ id, name, hostAccount, harnessLogins, defaultHarness }) =>
      answer(() => {
        const { provider, host, configDir, login } = hostAccount;
        upsert.run(
          id,
          name,
          provider,
          host,
          configDir,
          login ?? null,
          JSON.stringify(harnessLogins),
          defaultHarness ?? null,
        );
      }),
    remove: (id) =>
      answer(() => {
        const without = (mapping: Readonly<Record<string, string>>) =>
          Object.fromEntries(
            Object.entries(mapping).filter(([, profileId]) => profileId !== id),
          );
        transaction(db, () => {
          drop.run(id);
          if (activeId() === id) settings.set(ACTIVE, null);
          const { repos, owners } = mappings();
          settings.set(MAPPINGS, {
            repos: without(repos),
            owners: without(owners),
          });
        });
      }),
    activeId: () => answer(activeId),
    setActive: (id) => answer(() => settings.set(ACTIVE, id)),
    mappings: () => answer(mappings),
    setMappings: (value) => answer(() => settings.set(MAPPINGS, value)),
  };
}
