import { describe, expect, it } from "vitest";
import { concurrencyKey, resolveProfile } from "./index";

const repo = { owner: "tallgrass", name: "ledger-web" };
const none = { repos: {}, owners: {} };

describe("resolveProfile", () => {
  it("prefers the repo's mapping over its owner's and the active profile", () => {
    const mappings = {
      repos: { "tallgrass/ledger-web": "client" },
      owners: { tallgrass: "work" },
    };
    expect(resolveProfile(repo, mappings, "personal")).toEqual({
      kind: "profile",
      profileId: "client",
      source: "repo",
    });
  });

  it("uses the owner's mapping for a repo without its own", () => {
    const mappings = {
      repos: { "tallgrass/other": "client" },
      owners: { tallgrass: "work" },
    };
    expect(resolveProfile(repo, mappings, "personal")).toEqual({
      kind: "profile",
      profileId: "work",
      source: "owner",
    });
  });

  it("falls back to the active profile", () => {
    expect(resolveProfile(repo, none, "personal")).toEqual({
      kind: "profile",
      profileId: "personal",
      source: "active",
    });
  });

  it("matches names whatever their case", () => {
    const mappings = { repos: {}, owners: { TallGrass: "work" } };
    expect(resolveProfile(repo, mappings, null)).toMatchObject({
      profileId: "work",
    });
  });

  it.each([
    ["nothing is mapped", repo, none],
    [
      "only other repos are mapped",
      repo,
      { repos: { "tallgrass/other": "client" }, owners: { acme: "work" } },
    ],
    [
      "the owner is named like an object member",
      { owner: "constructor", name: "x" },
      none,
    ],
  ])(
    "answers none without an active profile when %s",
    (_name, ref, mappings) => {
      expect(resolveProfile(ref, mappings, null)).toEqual({ kind: "none" });
    },
  );
});

describe("concurrencyKey", () => {
  const profile = (configDir?: string) => ({
    harnessLogins: configDir ? { codex: { configDir } } : {},
  });

  it("is shared by profiles that use the same login", () => {
    expect(concurrencyKey(profile("/logins/a"), "codex")).toBe(
      concurrencyKey(profile("/logins/a"), "codex"),
    );
    expect(concurrencyKey(profile(), "codex")).toBe(
      concurrencyKey(profile(), "codex"),
    );
  });

  it("differs by login and by harness", () => {
    const keys = [
      concurrencyKey(profile("/logins/a"), "codex"),
      concurrencyKey(profile("/logins/b"), "codex"),
      concurrencyKey(profile(), "codex"),
      concurrencyKey(profile("/logins/a"), "opencode"),
    ];
    expect(new Set(keys).size).toBe(keys.length);
  });
});
