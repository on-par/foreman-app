import {
  type Outcome,
  type Profile,
  type ProviderFailure,
  providerOutcome,
} from "@foreman-app/core";
import {
  createCiProvider,
  createGhRunner,
  createGitHost,
  createTrackerProvider,
} from "@foreman-app/providers";
import type { Context } from "../compose";
import type { ChannelOf, Handlers } from "../ipc";
import type { ProfilesArea } from "../profiles/register";
import type { StoreArea } from "../store/register";
import { createTriage } from "./triage";
import { watchWindows, windowState } from "./window";

export type GithubArea = ReturnType<typeof register>;

/** Reads GitHub for the active profile: pull requests, checks and issues. */
export function register({
  log,
  process,
  send,
  store,
}: Context & { store: StoreArea; profiles: ProfilesArea }) {
  /** What every adapter takes. */
  const as = (profile: Profile) =>
    [createGhRunner(process, profile, log), profile, log] as const;
  const triage = createTriage({
    log,
    send,
    profiles: store.profiles,
    cache: store.prCache,
    settings: store.settings,
    createHost: (profile) => createGitHost(...as(profile)),
    windowState,
  });
  watchWindows(triage.windowChanged);

  const read = async <T>(
    id: string,
    run: (profile: Profile) => Promise<T>,
  ): Promise<Outcome<T, ProviderFailure>> => {
    const [profiles, activeId] = await Promise.all([
      store.profiles.list(),
      store.profiles.activeId(),
    ]);
    const active = profiles.find((profile) => profile.id === activeId);
    if (active) return providerOutcome(run(active), log, id);
    log("warn", id, "NO_PROFILE");
    return { ok: false, failure: { code: "notLoggedIn" } };
  };

  const handlers: Handlers<ChannelOf<"triage" | "checks" | "issues">> = {
    "triage:get": triage.get,
    "triage:refresh": triage.refresh,
    "triage:setAutoRefresh": triage.setAutoRefresh,
    "checks:list": (pr) =>
      read("checks.list", (profile) =>
        createCiProvider(...as(profile)).listChecks(pr),
      ),
    "checks:runs": (pr) =>
      read("checks.runs", (profile) =>
        createCiProvider(...as(profile)).listRuns(pr),
      ),
    "issues:list": (query) =>
      read("issues.list", (profile) =>
        createTrackerProvider(...as(profile)).listIssues(query),
      ),
    "issues:get": (ref) =>
      read("issues.get", (profile) =>
        createTrackerProvider(...as(profile)).getIssue(ref),
      ),
    "issues:repositories": () =>
      read("issues.repositories", async (profile) => [
        ...(await createGitHost(...as(profile)).listRepositories()),
      ]),
  };
  return {
    handlers,
    refreshNow: triage.refreshNow,
    findPullRequest: triage.findPullRequest,
  };
}
