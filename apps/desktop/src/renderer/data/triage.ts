import {
  type CiProvider,
  defaultTriageUiState,
  type ProfileSummary,
  type RepoRef,
  type TrackerProvider,
  type TriageUiState,
  type Viewer,
} from "@foreman-app/core";
import type { TriageScreenProps } from "../screens/TriageScreen";

/** What the screens read. The actions of `ci` and `tracker` are in `useActions`. */
export interface TriageScreenData {
  viewer: Viewer;
  ui: TriageUiState;
  onUiChange: TriageScreenProps["onUiChange"];
  load: TriageScreenProps["load"];
  ci: Omit<CiProvider, "rerun">;
  tracker: Omit<TrackerProvider, "comment">;
  /** The repos whose issues can be shown. */
  repos: readonly RepoRef[];
}

const stub: TriageScreenData = {
  viewer: { login: "" },
  ui: defaultTriageUiState,
  onUiChange: () => {},
  load: () =>
    Promise.resolve({
      state: "ready",
      prs: [],
      updatedAt: new Date().toISOString(),
    }),
  ci: {
    listChecks: () => Promise.resolve([]),
    listRuns: () => Promise.resolve([]),
  },
  tracker: {
    listIssues: () =>
      Promise.resolve({ items: [], totalCount: 0, nextCursor: null }),
    getIssue: () => Promise.reject(new Error("Not implemented")),
  },
  repos: [],
};

/** One profile's pull requests, checks and issues. Stub: all empty. */
export const useTriage: (profile: ProfileSummary | null) => TriageScreenData =
  () => stub;
