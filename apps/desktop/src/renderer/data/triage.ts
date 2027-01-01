import {
  type CiProvider,
  defaultTriageUiState,
  type Outcome,
  type PrRef,
  type ProfileId,
  type ProfileSummary,
  ProviderError,
  type ProviderFailure,
  type RepoRef,
  type TrackerProvider,
  type TriageSnapshot,
  type TriageUiState,
  type Viewer,
} from "@foreman-app/core";
import type { Toggle } from "@foreman-app/ui";
import { useEffect, useMemo, useState } from "react";
import type { Args } from "../../shared/ipc";
import { errorCode, log } from "../../shared/log";
import type { LiveTriage, TriageScreenProps } from "../screens/TriageScreen";

/** What the screens read. The actions of `ci` and `tracker` are in `useActions`. */
export interface TriageScreenData {
  /** Changes with the account, whose screens must share nothing. */
  key: string;
  viewer: Viewer;
  ui: TriageUiState;
  onUiChange: TriageScreenProps["onUiChange"];
  load: TriageScreenProps["load"];
  live: LiveTriage;
  autoUpdate: Toggle;
  ci: Omit<CiProvider, "rerun">;
  tracker: Omit<TrackerProvider, "comment">;
  /** The repos whose issues can be shown. */
  repos: readonly RepoRef[];
}

const { foreman } = window;

const warn = (id: string) => (error: unknown) =>
  log("warn", id, errorCode(error));

/** The value, or the rejection that the provider ports promise. */
async function valueOf<T>(
  answer: Promise<Outcome<T, ProviderFailure>>,
): Promise<T> {
  const outcome = await answer;
  if (!outcome.ok) throw new ProviderError(outcome.failure);
  return outcome.value;
}

const toRef = ({ repo, number, headSha }: PrRef): PrRef => ({
  repo,
  number,
  headSha,
});
const ci: TriageScreenData["ci"] = {
  listChecks: (pr) => valueOf(foreman.invoke("checks:list", toRef(pr))),
  listRuns: (pr) => valueOf(foreman.invoke("checks:runs", toRef(pr))),
};
const tracker: TriageScreenData["tracker"] = {
  listIssues: (query) => valueOf(foreman.invoke("issues:list", query)),
  getIssue: ({ repo, number }) =>
    valueOf(foreman.invoke("issues:get", { repo, number })),
};

const loading: LiveTriage = { state: "loading" };

function toLive({ prs, updatedAt, refresh }: TriageSnapshot): LiveTriage {
  const last = updatedAt === null ? undefined : { prs, updatedAt };
  switch (refresh.state) {
    case "ready":
      return last ? { state: "ready", ...last } : loading;
    case "rateLimited":
      return { ...refresh, last };
    case "error":
      return { state: "failed", last };
    case "loading":
    case "disconnected":
      return { state: refresh.state, last };
  }
}

const load = async () => toLive(await foreman.invoke("triage:refresh"));

/** The repos of the listed PRs, then the account's others, each one once. */
function reposOf(prs: TriageSnapshot["prs"], others: readonly RepoRef[]) {
  const all = [...prs.map(({ repo }) => repo), ...others];
  return [
    ...new Map(
      all.map((repo) => [`${repo.owner}/${repo.name}`, repo]),
    ).values(),
  ];
}

/** What has loaded for one account. Null while it has not. */
interface Loaded {
  key: string;
  snapshot: TriageSnapshot | null;
  ui: TriageUiState | null;
  repos: readonly RepoRef[] | null;
}

const keyOf = (id: ProfileId, login: string | null) => `${id} ${login ?? ""}`;

/** One profile's pull requests, checks and issues. The main process refreshes them. */
export function useTriage(profile: ProfileSummary | null): TriageScreenData {
  const id = profile?.id ?? null;
  const login = profile?.login ?? null;
  const key = id === null ? "" : keyOf(id, login);
  const [stored, setStored] = useState<Loaded | null>(null);
  // Never what another account loaded.
  const loaded = stored?.key === key ? stored : null;
  const { snapshot = null, ui = null, repos = null } = loaded ?? {};

  /** Does nothing once another account has taken over. */
  const change = (part: Partial<Loaded>) =>
    setStored((current) =>
      current?.key === key ? { ...current, ...part } : current,
    );
  const show = (next: TriageSnapshot) => {
    if (next.profileId === id) change({ snapshot: next });
  };

  useEffect(() => {
    if (id === null) return;
    setStored({ key, snapshot: null, ui: null, repos: null });
    const stop = foreman.on("triage:changed", show);
    foreman.invoke("uiState:get", id).then(
      (saved) => change({ ui: saved }),
      (error: unknown) => {
        warn("uiState.get")(error);
        change({ ui: defaultTriageUiState });
      },
    );
    return stop;
    // `key` stands for the id and the login that the closures use.
  }, [key]);

  // Asks again once the same account has signed in again: nothing else ends
  // `disconnected`.
  const isConnected = profile?.status === "connected";
  useEffect(() => {
    if (id !== null)
      foreman.invoke("triage:get").then(show, warn("triage.get"));
  }, [key, isConnected]);

  // Asks again after each refresh, until there is an answer.
  const updatedAt = snapshot?.updatedAt;
  const needsRepos = loaded !== null && repos === null;
  useEffect(() => {
    if (needsRepos)
      valueOf(foreman.invoke("issues:repositories")).then(
        (found) => change({ repos: found }),
        warn("issues.repositories"),
      );
  }, [key, needsRepos, updatedAt]);

  // The list waits for the saved favorites and mutes, or a click could undo them.
  const live = useMemo(
    () => (snapshot && ui ? toLive(snapshot) : loading),
    [snapshot, ui !== null],
  );

  return {
    key,
    viewer: snapshot?.viewer ?? { login: login ?? "" },
    ui: ui ?? defaultTriageUiState,
    onUiChange: (patch) => {
      if (id === null) return;
      setStored((current) =>
        current?.key === key && current.ui
          ? { ...current, ui: { ...current.ui, ...patch } }
          : current,
      );
      foreman
        // The contract only lacks `readonly`.
        .invoke("uiState:set", id, patch as Args<"uiState:set">[1])
        .catch(warn("uiState.set"));
    },
    load,
    live,
    autoUpdate: {
      checked: snapshot?.autoRefresh ?? true,
      onChange: (on) => {
        foreman
          .invoke("triage:setAutoRefresh", on)
          .then(show, warn("triage.setAutoRefresh"));
      },
    },
    ci,
    tracker,
    repos: reposOf(snapshot?.prs ?? [], repos ?? []),
  };
}
