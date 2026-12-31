import { randomUUID } from "node:crypto";
import { mkdir, rm } from "node:fs/promises";
import { join } from "node:path";
import type {
  ConnectFailure,
  Log,
  Outcome,
  ProcessPort,
  Profile,
  ProfileId,
  ProfileStore,
  ProfileSummary,
  ProviderFailure,
} from "@foreman-app/core";
import { errorCode } from "../../shared/log";
import type { Send } from "../ipc";
import { HOST } from "./gh";
import { checkLogin, type Login } from "./login";
import { signIn } from "./sign-in";

/** The name of a profile until its account is known. */
const UNNAMED = "New account";

export interface ProfilesOptions {
  log: Log;
  process: ProcessPort;
  send: Send;
  dataDir: string;
  store: ProfileStore;
  /** Forgets what was loaded for a profile, once it has another account. */
  clearCache: (id: ProfileId) => void;
  /** Where the user's own `gh` keeps its login. */
  ghConfigDir: string;
}

/** The user's profiles and their GitHub logins (ADR 0008, 0009). */
export function createProfiles({
  log,
  process,
  send,
  dataDir,
  store,
  clearCache,
  ghConfigDir,
}: ProfilesOptions) {
  const statuses = new Map<ProfileId, ProfileSummary["status"]>();
  /** The newest check of each profile. An older one that ends later is void. */
  const checks = new Map<ProfileId, symbol>();
  const signingIn = new Map<ProfileId, AbortController>();
  const profileDir = (id: ProfileId) => join(dataDir, "profiles", id);

  const find = async (id: ProfileId) =>
    (await store.list()).find((profile) => profile.id === id);

  const summaries = async (): Promise<ProfileSummary[]> => {
    const [profiles, activeId] = await Promise.all([
      store.list(),
      store.activeId(),
    ]);
    return profiles.map(({ id, name, hostAccount }) => ({
      id,
      name,
      login: hostAccount.login ?? null,
      status: statuses.get(id) ?? "unknown",
      active: id === activeId,
    }));
  };
  const announce = async () => {
    const all = await summaries();
    send("profiles:changed", all);
    return all;
  };

  /** Keeps what a check found. False when nothing changed. */
  const apply = async (id: ProfileId, found: Login): Promise<boolean> => {
    // Read again: the user may have removed it in the meantime.
    const profile = await find(id);
    if (!profile) return false;
    const { hostAccount, name } = profile;
    const isSameStatus = statuses.get(id) === found.status;
    statuses.set(id, found.status);
    if (found.status !== "connected" || found.login === hostAccount.login)
      return !isSameStatus;
    if (hostAccount.login) clearCache(id);
    await store.save({
      ...profile,
      name: name === UNNAMED || name === hostAccount.login ? found.login : name,
      hostAccount: { ...hostAccount, login: found.login },
    });
    return true;
  };

  const check = async ({ id, hostAccount }: Profile) => {
    const turn = Symbol(id);
    checks.set(id, turn);
    const found = await checkLogin(process, hostAccount.configDir, log);
    if (checks.get(id) === turn && (await apply(id, found))) await announce();
  };
  /** Nobody waits for it. The answer arrives as `profiles:changed`. */
  const checkSoon = (profiles: readonly Profile[]) => {
    for (const profile of profiles)
      check(profile).catch((error: unknown) => {
        log("warn", "profiles.check", errorCode(error));
      });
  };

  const add = async (
    name: string,
    configDir: string,
    id: ProfileId = randomUUID(),
  ) => {
    await store.save({
      id,
      name,
      hostAccount: { provider: "github", host: HOST, configDir },
      harnessLogins: {},
    });
    return id;
  };

  const adopt = async (
    name: string | undefined,
  ): Promise<Outcome<{ profileId: ProfileId }, ProviderFailure>> => {
    const found = await checkLogin(process, ghConfigDir, log);
    if (found.status !== "connected")
      return {
        ok: false,
        failure:
          found.status === "unknown" ? found.failure : { code: "notLoggedIn" },
      };
    const existing = (await store.list()).find(
      ({ hostAccount }) => hostAccount.configDir === ghConfigDir,
    );
    const profileId = existing?.id ?? (await add(name ?? UNNAMED, ghConfigDir));
    await finish(profileId, found);
    return { ok: true, value: { profileId } };
  };

  /** A new login becomes the active profile. */
  const finish = async (id: ProfileId, found: Login) => {
    checks.delete(id);
    await apply(id, found);
    await store.setActive(id);
    return announce();
  };

  const connect = async (
    { id, hostAccount: { configDir } }: Profile,
    signal: AbortSignal,
  ): Promise<Outcome<ProfileSummary[], ConnectFailure>> => {
    // The user may have signed in from a terminal since the last check.
    let found = await checkLogin(process, configDir, log);
    if (found.status !== "connected" && !signal.aborted) {
      const failure = await signIn(
        process,
        {
          configDir,
          signal,
          onCode: (code) =>
            send("profiles:deviceCode", { profileId: id, ...code }),
        },
        log,
      );
      if (failure) return { ok: false, failure };
      found = await checkLogin(process, configDir, log);
    }
    if (signal.aborted || !(await find(id)))
      return { ok: false, failure: { code: "cancelled" } };
    if (found.status !== "connected")
      return {
        ok: false,
        failure:
          found.status === "unknown" ? found.failure : { code: "notLoggedIn" },
      };
    return { ok: true, value: await finish(id, found) };
  };

  return {
    /** Answers at once with what is known, and checks every login meanwhile. */
    list: async (): Promise<ProfileSummary[]> => {
      checkSoon(await store.list());
      return summaries();
    },

    create: async ({
      name,
      github,
    }: {
      name?: string;
      github: "adopt" | "connect";
    }): Promise<Outcome<{ profileId: ProfileId }, ProviderFailure>> => {
      if (github === "adopt") return adopt(name);
      const id = randomUUID();
      const configDir = join(profileDir(id), "gh");
      await mkdir(configDir, { recursive: true, mode: 0o700 });
      await add(name ?? UNNAMED, configDir, id);
      statuses.set(id, "signedOut");
      await announce();
      return { ok: true, value: { profileId: id } };
    },

    setActive: async (id: ProfileId): Promise<ProfileSummary[]> => {
      const profile = await find(id);
      if (!profile) {
        log("warn", "profiles.setActive", "NOT_FOUND");
        return summaries();
      }
      await store.setActive(id);
      checkSoon([profile]);
      return announce();
    },

    /** Forgets the profile, and deletes only the directory the app made for it. */
    remove: async (id: ProfileId): Promise<ProfileSummary[]> => {
      signingIn.get(id)?.abort();
      await store.remove(id);
      statuses.delete(id);
      checks.delete(id);
      try {
        await rm(profileDir(id), { recursive: true, force: true });
      } catch (error) {
        log("warn", "profiles.remove", errorCode(error));
      }
      return announce();
    },

    connectGitHub: async (
      id: ProfileId,
    ): Promise<Outcome<ProfileSummary[], ConnectFailure>> => {
      const profile = await find(id);
      if (!profile) {
        log("warn", "profiles.connect", "NOT_FOUND");
        return { ok: false, failure: { code: "failed" } };
      }
      signingIn.get(id)?.abort();
      const controller = new AbortController();
      signingIn.set(id, controller);
      try {
        return await connect(profile, controller.signal);
      } finally {
        if (signingIn.get(id) === controller) signingIn.delete(id);
      }
    },

    cancelConnect: (id: ProfileId): void => {
      signingIn.get(id)?.abort();
    },
  };
}
