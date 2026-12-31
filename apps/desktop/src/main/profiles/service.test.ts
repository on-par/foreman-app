import { existsSync, mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import {
  createFakeProcess,
  type ProcessPort,
  type ProcessResult,
  type ProcessSpec,
} from "@foreman-app/core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { migrate } from "../store/database";
import { migrations } from "../store/migrations";
import { createProfileStore } from "../store/profiles";
import { createSettings } from "../store/settings";
import { createProfiles } from "./service";

let dataDir: string;
beforeEach(() => {
  dataDir = mkdtempSync(join(tmpdir(), "foreman-profiles-"));
});
afterEach(() => {
  rmSync(dataDir, { recursive: true });
});

const exited = (exitCode: number, stderr = ""): ProcessResult => ({
  status: "exited",
  exitCode,
  stdout: "",
  stderr,
});

const devicePrompt = [
  "! One-time code (AB12-CD34) copied to clipboard",
  "Open this URL to continue in your web browser: https://github.com/login/device",
];

/** A `gh` that keeps one login for each config dir. */
function setup() {
  const logins = new Map<string, string>();
  const gh = {
    /** What `gh auth status` says instead of the truth. */
    broken: null as ProcessResult | null,
    /** Whose login a config dir without its own one falls back to. */
    keychain: null as string | null,
    /** How the user ends a sign-in. */
    signIn: (() => Promise.resolve(exited(1))) as (
      dir: string,
    ) => Promise<ProcessResult>,
    prompt: devicePrompt,
  };
  const status = createFakeProcess(({ args, env }) => {
    if (gh.broken) return gh.broken;
    const dir = env?.GH_CONFIG_DIR ?? "";
    const login = logins.get(dir);
    if (args[0] === "api") return { stdout: `${gh.keychain ?? login}\n` };
    const account = { state: "success", active: true, login };
    return {
      stdout: JSON.stringify({
        hosts: login ? { "github.com": [account] } : {},
      }),
    };
  });
  const isSignIn = ({ args }: ProcessSpec) => args[1] === "login";
  const process: ProcessPort = {
    run: async (spec, options) => {
      if (!isSignIn(spec)) return status.run(spec, options);
      for (const line of gh.prompt) options?.onLine?.(line, "stderr");
      const cancelled = new Promise<ProcessResult>((resolve) => {
        options?.signal?.addEventListener("abort", () =>
          resolve({ status: "cancelled" }),
        );
      });
      return Promise.race([
        cancelled,
        gh.signIn(spec.env?.GH_CONFIG_DIR ?? ""),
      ]);
    },
  };

  const db = new DatabaseSync(":memory:");
  migrate(db, migrations);
  const lines: string[] = [];
  const log = (level: string, id: string, code: string) => {
    lines.push(`${level} ${id} ${code}`);
  };
  const events: [string, unknown][] = [];
  const cleared: string[] = [];
  const store = createProfileStore(db, createSettings(db, log), log);
  const profiles = createProfiles({
    log,
    process,
    send: (event, payload) => events.push([event, payload]),
    dataDir,
    store,
    clearCache: (id) => cleared.push(id),
    ghConfigDir: "/home/m/.config/gh",
  });
  /** The user approves the code as `login`. */
  const approveAs = (login: string) => {
    gh.signIn = (dir) => {
      logins.set(dir, login);
      return Promise.resolve(exited(0));
    };
  };
  const connect = async () => {
    const created = await profiles.create({ github: "connect" });
    if (!created.ok) throw new Error("Expected a profile");
    const { profileId } = created.value;
    return { profileId, result: await profiles.connectGitHub(profileId) };
  };
  return {
    ...{ logins, gh, lines, events, cleared, store, profiles },
    ...{ approveAs, connect },
  };
}

describe("adopting the user's own gh login", () => {
  it("makes it the active profile, named after the account", async () => {
    const { logins, profiles, store, events } = setup();
    logins.set("/home/m/.config/gh", "mrivera");
    const result = await profiles.create({ github: "adopt" });

    expect(result).toMatchObject({ ok: true });
    const expected = [
      expect.objectContaining({
        ...{ name: "mrivera", login: "mrivera" },
        ...{ status: "connected", active: true },
      }),
    ];
    expect(await profiles.list()).toEqual(expected);
    expect(events.at(-1)).toEqual(["profiles:changed", expected]);
    expect((await store.list())[0]?.hostAccount.configDir).toBe(
      "/home/m/.config/gh",
    );
  });

  it("does not add the same login twice", async () => {
    const { logins, profiles } = setup();
    logins.set("/home/m/.config/gh", "mrivera");
    const first = await profiles.create({ github: "adopt" });
    expect(await profiles.create({ github: "adopt" })).toEqual(first);
    expect(await profiles.list()).toHaveLength(1);
  });

  it.each([
    ["there is no login", null, "notLoggedIn"],
    ["gh is missing", { status: "notInstalled" } as const, "notInstalled"],
    ["GitHub is out of reach", exited(1, "dial tcp: no such host"), "network"],
  ])("adds nothing when %s", async (_name, broken, code) => {
    const { gh, profiles } = setup();
    gh.broken = broken;
    expect(await profiles.create({ github: "adopt" })).toEqual({
      ok: false,
      failure: { code },
    });
    expect(await profiles.list()).toEqual([]);
  });
});

describe("connecting with a one-time code", () => {
  it("shows the code, then activates the account that signed in", async () => {
    const { approveAs, connect, events, store } = setup();
    approveAs("mrivera-dev");
    const { profileId, result } = await connect();

    expect(events).toContainEqual([
      "profiles:deviceCode",
      {
        profileId,
        userCode: "AB12-CD34",
        url: "https://github.com/login/device",
      },
    ]);
    expect(result).toEqual({
      ok: true,
      value: [
        {
          ...{ id: profileId, name: "mrivera-dev", login: "mrivera-dev" },
          ...{ status: "connected", active: true },
        },
      ],
    });
    // Its own directory, so it shares no login with another profile.
    expect((await store.list())[0]?.hostAccount.configDir).toBe(
      join(dataDir, "profiles", profileId, "gh"),
    );
  });

  it("reads the wording of older versions of gh", async () => {
    const { gh, connect, events } = setup();
    gh.prompt = [
      "! First copy your one-time code: AB12-CD34",
      "Open this URL to continue in your web browser: https://github.com/login/device",
    ];
    await connect();
    expect(events).toContainEqual([
      "profiles:deviceCode",
      expect.objectContaining({ userCode: "AB12-CD34" }),
    ]);
  });

  it("stops when the user cancels", async () => {
    const { gh, profiles, events } = setup();
    gh.signIn = () => new Promise(() => {});
    const created = await profiles.create({ github: "connect" });
    const profileId = created.ok ? created.value.profileId : "";
    const connecting = profiles.connectGitHub(profileId);
    await vi.waitFor(() => {
      expect(events.at(-1)?.[0]).toBe("profiles:deviceCode");
    });
    profiles.cancelConnect(profileId);
    expect(await connecting).toEqual({
      ok: false,
      failure: { code: "cancelled" },
    });
  });

  it("fails plainly when gh shows no code", async () => {
    const { gh, connect, lines } = setup();
    gh.prompt = [];
    expect((await connect()).result).toEqual({
      ok: false,
      failure: { code: "failed" },
    });
    expect(lines).toContain("warn gh.login NO_DEVICE_CODE");
  });

  it("never logs the code or a config path", async () => {
    const { connect, lines } = setup();
    await connect();
    expect(lines).toContain("warn gh.login EXIT_1");
    expect(lines.join()).not.toMatch(/AB12|\//);
  });

  it("does not bring back a profile that was removed meanwhile", async () => {
    const { gh, logins, profiles, store } = setup();
    const created = await profiles.create({ github: "connect" });
    const profileId = created.ok ? created.value.profileId : "";
    gh.signIn = async (dir) => {
      await store.remove(profileId);
      logins.set(dir, "mrivera");
      return exited(0);
    };
    expect(await profiles.connectGitHub(profileId)).toMatchObject({
      ok: false,
    });
    expect(await store.list()).toEqual([]);
  });
});

describe("checking a login", () => {
  async function connected() {
    const all = setup();
    all.approveAs("mrivera");
    const { profileId } = await all.connect();
    all.events.length = 0;
    /** What the check in the background tells the renderer. */
    const recheck = async () => {
      await all.profiles.list();
      await vi.waitFor(() => {
        expect(all.events).not.toEqual([]);
      });
      return (all.events.at(-1)?.[1] as unknown[])[0];
    };
    return { ...all, profileId, recheck };
  }

  it("tells the renderer when the user signed out elsewhere", async () => {
    const { logins, recheck } = await connected();
    logins.clear();
    expect(await recheck()).toMatchObject({
      login: "mrivera",
      status: "signedOut",
    });
  });

  it("does not trust another account that answers from the keychain", async () => {
    const { gh, recheck, lines } = await connected();
    gh.keychain = "someone-else";
    expect(await recheck()).toMatchObject({ status: "signedOut" });
    expect(lines).toContain("warn gh.user OTHER_ACCOUNT");
  });

  it("does not call the user signed out without a connection", async () => {
    const { gh, recheck } = await connected();
    gh.broken = exited(1, "dial tcp: i/o timeout");
    expect(await recheck()).toMatchObject({ status: "unknown" });
  });

  it("drops the cached list once the account is another one", async () => {
    const { logins, recheck, cleared, profileId } = await connected();
    for (const dir of logins.keys()) logins.set(dir, "mrivera-labs");
    expect(await recheck()).toMatchObject({
      ...{ login: "mrivera-labs", name: "mrivera-labs" },
      status: "connected",
    });
    expect(cleared).toEqual([profileId]);
  });

  it("signs in again without a code when a terminal already did", async () => {
    const { logins, profiles, profileId, recheck, events } = await connected();
    const [dir = ""] = logins.keys();
    logins.clear();
    await recheck();
    logins.set(dir, "mrivera");
    events.length = 0;
    expect(await profiles.connectGitHub(profileId)).toMatchObject({ ok: true });
    expect(events.map(([name]) => name)).toEqual(["profiles:changed"]);
  });
});

describe("switching and removing", () => {
  it("tells the renderer which profile is active now", async () => {
    const { approveAs, connect, profiles, events } = setup();
    approveAs("mrivera");
    const first = await connect();
    approveAs("mrivera-dev");
    await connect();
    events.length = 0;
    await profiles.setActive(first.profileId);
    expect(events[0]).toEqual([
      "profiles:changed",
      [
        expect.objectContaining({ login: "mrivera", active: true }),
        expect.objectContaining({ login: "mrivera-dev", active: false }),
      ],
    ]);
  });

  it("keeps the active profile when asked for one that does not exist", async () => {
    const { approveAs, connect, profiles, lines } = setup();
    approveAs("mrivera");
    await connect();
    expect(await profiles.setActive("nobody")).toMatchObject([
      { login: "mrivera", active: true },
    ]);
    expect(lines).toContain("warn profiles.setActive NOT_FOUND");
  });

  it("deletes the directory of a profile, but never an adopted one", async () => {
    const { approveAs, connect, profiles, store } = setup();
    approveAs("mrivera");
    const { profileId } = await connect();
    const adopted = join(dataDir, "adopted");
    mkdirSync(adopted);
    const [own] = await store.list();
    if (!own) throw new Error("Expected a profile");
    await store.save({
      ...own,
      id: "adopted",
      hostAccount: { ...own.hostAccount, configDir: adopted },
    });

    await profiles.remove(profileId);
    await profiles.remove("adopted");
    expect(existsSync(own.hostAccount.configDir)).toBe(false);
    expect(existsSync(adopted)).toBe(true);
    expect(await store.list()).toEqual([]);
  });
});
