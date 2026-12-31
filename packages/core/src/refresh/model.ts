import type { NormalizedPR, Viewer } from "../model";
import type { ProfileId } from "../profiles";
import type { RateInfo } from "../provider";

/** How the newest refresh went. Times are ISO 8601. */
export type RefreshState =
  | { state: "loading" | "ready" | "disconnected" | "error" }
  | { state: "rateLimited"; retryAt: string };

/** Everything the triage screen shows for one profile. */
export interface TriageSnapshot {
  /** Null while no profile is active. */
  profileId: ProfileId | null;
  viewer: Viewer | null;
  /** The last list that loaded, whatever `refresh` says. */
  prs: readonly NormalizedPR[];
  /** When `prs` loaded, or null when none ever has. */
  updatedAt: string | null;
  refresh: RefreshState;
  autoRefresh: boolean;
}

/** What the refresh scheduler reacts to. */
export type SchedulerEvent =
  | { type: "windowChanged"; window: "focused" | "blurred" | "hidden" }
  | { type: "autoRefreshChanged"; on: boolean }
  | { type: "refreshRequested" | "timerFired" }
  /** `isSettled` is false while the host still works out if a PR can merge. */
  | { type: "refreshed"; limit: RateInfo; isSettled: boolean }
  | { type: "rateLimited"; retryAt: string }
  | { type: "refreshFailed"; state: "disconnected" | "error" };

/** What the host does for it. A new timer replaces the one before. */
export type SchedulerEffect =
  { type: "refresh" | "clearTimer" } | { type: "setTimer"; ms: number };
