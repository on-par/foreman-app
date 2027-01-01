import {
  type GitHostProvider,
  isSettled,
  type Log,
  type NormalizedPR,
  type Profile,
  type ProfileId,
  type ProfileStore,
  type ProviderFailure,
  type PrRef,
  providerOutcome,
  type SchedulerEvent,
  type SchedulerState,
  scheduleRefresh,
  startScheduler,
  type TriageSnapshot,
} from "@foreman-app/core";
import { z } from "zod";
import { errorCode } from "../../shared/log";
import type { Send } from "../ipc";
import type { PrCache } from "../store/pr-cache";
import type { Settings } from "../store/settings";
import type { WindowState } from "./window";

const AUTO_REFRESH = "autoRefresh";
/** One page has up to 50 PRs from each search, and takes about 5 seconds. */
const MAX_PAGES = 4;

/** What is known about the PRs of one profile. */
interface Entry extends Pick<TriageSnapshot, "viewer" | "prs" | "updatedAt"> {
  id: ProfileId;
  /** Whose PRs these are. Another login gets a new entry. */
  login: string | undefined;
  scheduler: SchedulerState;
  timer?: NodeJS.Timeout;
  /** Settles when the refresh that runs now is over. It never rejects. */
  running?: Promise<void>;
}

export interface TriageOptions {
  log: Log;
  send: Send;
  profiles: ProfileStore;
  cache: PrCache;
  settings: Settings;
  createHost: (profile: Profile) => GitHostProvider;
  windowState: () => WindowState;
}

function toEvent(failure: ProviderFailure): SchedulerEvent {
  switch (failure.code) {
    case "rateLimited":
      return { type: "rateLimited", retryAt: failure.retryAt };
    case "notInstalled":
    case "notLoggedIn":
    case "ssoRequired":
      return { type: "refreshFailed", state: "disconnected" };
    case "network":
    case "failed":
      return { type: "refreshFailed", state: "error" };
  }
}

/** Every page, up to a cap. Pages overlap, because each search has its own. */
async function loadAll(host: GitHostProvider, log: Log) {
  const prs = new Map<string, NormalizedPR>();
  let page = await host.listPullRequests({ repos: [] });
  for (let count = 1; ; count++) {
    for (const pr of page.items) if (!prs.has(pr.id)) prs.set(pr.id, pr);
    const { limit, nextCursor: cursor } = page;
    if (cursor === null) return { prs: [...prs.values()], limit };
    if (count === MAX_PAGES) {
      log("warn", "triage.refresh", "TOO_MANY_PAGES");
      return { prs: [...prs.values()], limit };
    }
    page = await host.listPullRequests({ repos: [], cursor });
  }
}

/** Keeps the PRs of the active profile fresh, and tells the renderer (ADR 0007). */
export function createTriage({
  log,
  send,
  profiles,
  cache,
  settings,
  createHost,
  windowState,
}: TriageOptions) {
  const entries = new Map<ProfileId, Entry>();
  let activeId: ProfileId | null = null;
  let autoRefresh = settings.get(AUTO_REFRESH, z.boolean()) ?? true;

  const find = async (id: ProfileId | null) =>
    (await profiles.list()).find((profile) => profile.id === id);

  const toSnapshot = (entry: Entry | null): TriageSnapshot => ({
    profileId: entry?.id ?? null,
    viewer: entry?.viewer ?? null,
    prs: entry?.prs ?? [],
    updatedAt: entry?.updatedAt ?? null,
    refresh: entry?.scheduler.status ?? { state: "ready" },
    autoRefresh,
  });
  const isKept = (entry: Entry) => entries.get(entry.id) === entry;

  const forget = (entry: Entry) => {
    clearTimeout(entry.timer);
    if (isKept(entry)) entries.delete(entry.id);
  };

  /** Loads the list into the entry. Null when the entry is of no use any more. */
  const load = async (entry: Entry): Promise<SchedulerEvent | null> => {
    const profile = await find(entry.id);
    if (profile?.hostAccount.login !== entry.login || !profile) return null;
    const host = createHost(profile);
    const outcome = await providerOutcome(
      (async () => ({
        // The adapter rejects an answer from any other login.
        viewer: entry.login ? { login: entry.login } : await host.viewer(),
        ...(await loadAll(host, log)),
      }))(),
      log,
      "triage.refresh",
    );
    // The user may have removed the profile, or signed in as someone else.
    const latest = await find(entry.id);
    if (!isKept(entry) || latest?.hostAccount.login !== entry.login || !latest)
      return null;
    if (!outcome.ok) return toEvent(outcome.failure);

    const { viewer, prs, limit } = outcome.value;
    Object.assign(entry, { viewer, prs, updatedAt: new Date().toISOString() });
    try {
      cache.set(entry.id, {
        ...toSnapshot(entry),
        refresh: { state: "ready" },
      });
    } catch (error) {
      log("warn", "triage.cache", errorCode(error));
    }
    return { type: "refreshed", limit, isSettled: isSettled(prs) };
  };

  const refresh = async (entry: Entry) => {
    let event: SchedulerEvent | null;
    try {
      event = await load(entry);
    } catch (error) {
      log("error", "triage.refresh", errorCode(error));
      event = { type: "refreshFailed", state: "error" };
    }
    entry.running = undefined;
    if (event) dispatch(entry, event);
    else forget(entry);
  };

  const dispatch = (entry: Entry, event: SchedulerEvent) => {
    const { status } = entry.scheduler;
    const [next, effects] = scheduleRefresh(entry.scheduler, event, Date.now());
    entry.scheduler = next;
    for (const effect of effects) {
      if (effect.type === "refresh") {
        entry.running = refresh(entry);
        continue;
      }
      clearTimeout(entry.timer);
      if (effect.type === "setTimer")
        entry.timer = setTimeout(
          () => dispatch(entry, { type: "timerFired" }),
          effect.ms,
        );
    }
    if (next.status !== status && entry.id === activeId)
      send("triage:changed", toSnapshot(entry));
  };

  const open = ({ id, hostAccount: { login } }: Profile): Entry => {
    const known = entries.get(id);
    if (known?.login === login && known) return known;
    if (known) forget(known);
    const cached = cache.get(id);
    const entry: Entry = {
      id,
      login,
      viewer: cached?.viewer ?? null,
      prs: cached?.prs ?? [],
      updatedAt: cached?.updatedAt ?? null,
      // Out of sight until it is the active one.
      scheduler: startScheduler({ window: "hidden", autoRefresh }),
    };
    entries.set(id, entry);
    return entry;
  };

  /**
   * The entry of the profile that is active now. It refreshes when the user asks,
   * and when there is no answer from GitHub yet.
   */
  const activate = async (isAsked = false): Promise<Entry | null> => {
    const profile = await find(await profiles.activeId());
    const previous = activeId === null ? undefined : entries.get(activeId);
    activeId = profile?.id ?? null;
    if (previous && previous.id !== activeId)
      dispatch(previous, { type: "windowChanged", window: "hidden" });
    if (!profile) return null;

    const entry = open(profile);
    dispatch(entry, { type: "windowChanged", window: windowState() });
    const { endedAt, isRefreshing, status } = entry.scheduler;
    // The user comes back from signing in again.
    const isStuck = endedAt === null || status.state === "disconnected";
    if (isAsked || (isStuck && !isRefreshing))
      dispatch(entry, { type: "refreshRequested" });
    return entry;
  };

  /** Waits until nothing runs, also not what was asked for in the meantime. */
  const settle = async (entry: Entry) => {
    while (entry.running) await entry.running;
  };

  /** Fetches at once, and once more when an older refresh was still running. */
  const refreshNow = async (id: ProfileId): Promise<void> => {
    const profile = await find(id);
    if (!profile) {
      log("warn", "triage.refreshNow", "NOT_FOUND");
      return;
    }
    const entry = open(profile);
    dispatch(entry, { type: "refreshRequested" });
    await settle(entry);
  };

  return {
    get: async () => toSnapshot(await activate()),

    refresh: async () => {
      const entry = await activate(true);
      if (entry) await settle(entry);
      return toSnapshot(entry);
    },

    setAutoRefresh: async (on: boolean) => {
      settings.set(AUTO_REFRESH, on);
      autoRefresh = on;
      for (const entry of entries.values())
        dispatch(entry, { type: "autoRefreshChanged", on });
      return toSnapshot(await activate());
    },

    windowChanged: () => {
      const entry = activeId === null ? undefined : entries.get(activeId);
      if (entry)
        dispatch(entry, { type: "windowChanged", window: windowState() });
    },

    refreshNow,

    /** The PR as the last refresh found it, or null when it was not in there. */
    findPullRequest: (
      id: ProfileId,
      { repo, number }: Pick<PrRef, "repo" | "number">,
    ): NormalizedPR | null => {
      const prs = (entries.get(id) ?? cache.get(id))?.prs ?? [];
      return (
        prs.find(
          (pr) =>
            pr.number === number &&
            pr.repo.owner === repo.owner &&
            pr.repo.name === repo.name,
        ) ?? null
      );
    },
  };
}
