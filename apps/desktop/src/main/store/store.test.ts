import { DatabaseSync } from "node:sqlite";
import {
  defaultTriageUiState,
  fixtureNow,
  fixturePRs,
  fixtureViewer,
  type Profile,
  type TriageSnapshot,
} from "@foreman-app/core";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { migrate } from "./database";
import { migrations } from "./migrations";
import { createPrCache } from "./pr-cache";
import { createProfileStore } from "./profiles";
import { createSettings } from "./settings";
import { createUiStateStore } from "./ui-state";

const versionOf = (db: DatabaseSync) =>
  db.prepare("PRAGMA user_version").get()?.user_version;
const tablesOf = (db: DatabaseSync) =>
  db
    .prepare(
      "SELECT name FROM sqlite_schema WHERE type = 'table' ORDER BY name",
    )
    .all()
    .map(({ name }) => name);

describe("migrate", () => {
  const one = "CREATE TABLE one (id TEXT) STRICT";
  const two = "CREATE TABLE two (id TEXT) STRICT";

  it("runs only the migrations a database has not had", () => {
    const db = new DatabaseSync(":memory:");
    migrate(db, [one]);
    migrate(db, [one, two]);
    migrate(db, [one, two]);
    expect(tablesOf(db)).toEqual(["one", "two"]);
    expect(versionOf(db)).toBe(2);
  });

  it("undoes every step when one fails, and works once that is fixed", () => {
    const db = new DatabaseSync(":memory:");
    migrate(db, [one]);
    expect(() =>
      migrate(db, [one, two, "CREATE TABLE three (id TEXT); NOT SQL"]),
    ).toThrow(/syntax error/);
    expect(tablesOf(db)).toEqual(["one"]);
    expect(versionOf(db)).toBe(1);

    migrate(db, [one, two]);
    expect(tablesOf(db)).toEqual(["one", "two"]);
  });

  it("refuses a database from a newer version of the app", () => {
    const db = new DatabaseSync(":memory:");
    migrate(db, [one, two]);
    expect(() => migrate(db, [one])).toThrow(
      expect.objectContaining({ code: "DATABASE_TOO_NEW" }),
    );
    expect(versionOf(db)).toBe(2);
  });
});

const profile = (id: string, login?: string): Profile => ({
  id,
  name: id,
  hostAccount: {
    provider: "github",
    host: "github.com",
    configDir: `/logins/${id}/gh`,
    login,
  },
  harnessLogins: { codex: { configDir: `/logins/${id}/codex` } },
  defaultHarness: undefined,
});

async function setup() {
  const db = new DatabaseSync(":memory:");
  migrate(db, migrations);
  const lines: string[] = [];
  const log = (level: string, id: string, code: string) => {
    lines.push(`${level} ${id} ${code}`);
  };
  const settings = createSettings(db, log);
  const profiles = createProfileStore(db, settings, log);
  await profiles.save(profile("work", "mrivera"));
  await profiles.save(profile("personal"));
  return {
    db,
    lines,
    settings,
    profiles,
    uiState: createUiStateStore(db, log),
    prCache: createPrCache(db, log),
  };
}

const snapshot = (profileId: string): TriageSnapshot => ({
  profileId,
  viewer: fixtureViewer,
  prs: [...fixturePRs],
  updatedAt: fixtureNow.toISOString(),
  refresh: { state: "ready" },
  autoRefresh: true,
});

describe("profile store", () => {
  it("returns what was saved, in the order it was added", async () => {
    const { profiles } = await setup();
    expect(await profiles.list()).toEqual([
      profile("work", "mrivera"),
      profile("personal"),
    ]);
  });

  it("keeps a profile's state and list when the profile is saved again", async () => {
    const { profiles, uiState, prCache } = await setup();
    await uiState.set("work", { favorites: ["pr-1"] });
    prCache.set("work", snapshot("work"));
    await profiles.save({ ...profile("work", "mrivera-dev"), name: "Office" });

    expect((await profiles.list())[0]).toMatchObject({
      name: "Office",
      hostAccount: { login: "mrivera-dev" },
    });
    expect((await uiState.get("work")).favorites).toEqual(["pr-1"]);
    expect(prCache.get("work")).toEqual(snapshot("work"));
  });

  it("removes everything that belongs to a profile, and only that", async () => {
    const { profiles, uiState, prCache } = await setup();
    await profiles.setActive("work");
    await profiles.setMappings({
      repos: { "tallgrass/ledger-web": "work", "mrivera/notes": "personal" },
      owners: { tallgrass: "work" },
    });
    await uiState.set("work", { favorites: ["pr-1"] });
    await uiState.set("personal", { favorites: ["pr-2"] });
    prCache.set("work", snapshot("work"));

    await profiles.remove("work");
    expect(await profiles.list()).toEqual([profile("personal")]);
    expect(await profiles.activeId()).toBeNull();
    expect(await profiles.mappings()).toEqual({
      repos: { "mrivera/notes": "personal" },
      owners: {},
    });
    expect(prCache.get("work")).toBeNull();
    expect(await uiState.get("work")).toEqual(defaultTriageUiState);
    expect((await uiState.get("personal")).favorites).toEqual(["pr-2"]);
  });

  it("leaves another active profile alone", async () => {
    const { profiles } = await setup();
    await profiles.setActive("personal");
    await profiles.remove("work");
    expect(await profiles.activeId()).toBe("personal");
  });
});

describe("ui state store", () => {
  it("starts with the defaults and changes only what a patch names", async () => {
    const { uiState } = await setup();
    expect(await uiState.get("work")).toEqual(defaultTriageUiState);
    await uiState.set("work", { favorites: ["pr-1"], mutes: { "pr-2": "t" } });
    const after = await uiState.set("work", {
      collapsedGroups: ["quiet"],
      favorites: undefined,
    });
    expect(after).toEqual({
      ...defaultTriageUiState,
      favorites: ["pr-1"],
      mutes: { "pr-2": "t" },
      collapsedGroups: ["quiet"],
    });
    expect(await uiState.get("work")).toEqual(after);
    expect(await uiState.get("personal")).toEqual(defaultTriageUiState);
  });

  it("loses only the field that no longer fits, and logs it", async () => {
    const { db, uiState, lines } = await setup();
    await uiState.set("work", { favorites: ["pr-1"], sort: "repo" });
    db.exec(`UPDATE ui_state SET value = '"gone"' WHERE key = 'sort'`);
    db.exec(`INSERT INTO ui_state VALUES ('work', 'retired', '1')`);
    expect(await uiState.get("work")).toEqual({
      ...defaultTriageUiState,
      favorites: ["pr-1"],
    });
    expect(lines).toEqual(["warn uiState.sort ZodError"]);
  });

  it("rejects a change for a profile that does not exist", async () => {
    const { uiState } = await setup();
    await expect(uiState.set("nobody", { search: "x" })).rejects.toThrow(
      /FOREIGN KEY/,
    );
  });
});

describe("cache and settings", () => {
  it("ignores a cached list that an older version wrote", async () => {
    const { db, prCache, lines } = await setup();
    db.exec(`INSERT INTO pr_cache VALUES ('work', '{"prs":[{}]}')`);
    expect(prCache.get("work")).toBeNull();
    expect(lines).toEqual(["warn prCache.read ZodError"]);
  });

  it("replaces a setting, and answers null for one that is not set", async () => {
    const { settings } = await setup();
    expect(settings.get("autoRefresh", z.boolean())).toBeNull();
    settings.set("autoRefresh", true);
    settings.set("autoRefresh", false);
    expect(settings.get("autoRefresh", z.boolean())).toBe(false);
  });
});
