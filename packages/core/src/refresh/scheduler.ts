import type { NormalizedPR } from "../model";
import type { RateInfo } from "../provider";
import type { RefreshState, SchedulerEffect, SchedulerEvent } from "./model";

const FOCUSED_MS = 60_000;
/** Also while the host's request limit is nearly used up. */
const SLOW_MS = 5 * 60_000;
const LOW_SHARE = 0.1;
/** How soon to look again at what the host was still working out. */
const RECHECKS_MS = [5_000, 10_000, 20_000];
/** The clock here can be ahead of the host's, which would put a retry in the past. */
const MIN_PAUSE_MS = 10_000;

type Window = Extract<SchedulerEvent, { type: "windowChanged" }>["window"];

/** One account's refreshes (ADR 0007). Times are in milliseconds. */
export interface SchedulerState {
  window: Window;
  autoRefresh: boolean;
  status: RefreshState;
  isRefreshing: boolean;
  /** Someone asked while a refresh ran. Its answer can be older than that. */
  isAskedAgain: boolean;
  /** When the last refresh ended, or null when none has. */
  endedAt: number | null;
  limit: RateInfo | null;
  /** Refreshes in a row that brought an answer the host had not worked out. */
  unsettled: number;
}

type Step = [state: SchedulerState, effects: readonly SchedulerEffect[]];

export const startScheduler = (
  options: Pick<SchedulerState, "window" | "autoRefresh">,
): SchedulerState => ({
  ...options,
  status: { state: "loading" },
  isRefreshing: false,
  isAskedAgain: false,
  endedAt: null,
  limit: null,
  unsettled: 0,
});

/** A draft cannot merge, so nobody waits to hear whether it can. */
export const isSettled = (prs: readonly NormalizedPR[]): boolean =>
  !prs.some(({ isDraft, mergeState }) => !isDraft && mergeState === "unknown");

function dueAt(state: SchedulerState): number | null {
  const { window, autoRefresh, status, endedAt, limit, unsettled } = state;
  if (window === "hidden" || state.isRefreshing) return null;
  // Whatever the toggle says: the user was told when it tries again.
  if (status.state === "rateLimited") return Date.parse(status.retryAt);
  if (!autoRefresh || endedAt === null || status.state === "disconnected")
    return null;
  if (limit && limit.remaining < limit.limit * LOW_SHARE)
    return endedAt + SLOW_MS;
  return (
    endedAt +
    (RECHECKS_MS[unsettled - 1] ??
      (window === "focused" ? FOCUSED_MS : SLOW_MS))
  );
}

const refresh = (state: SchedulerState): Step => [
  {
    ...state,
    status: { state: "loading" },
    isRefreshing: true,
    isAskedAgain: false,
  },
  [{ type: "clearTimer" }, { type: "refresh" }],
];

function plan(state: SchedulerState, now: number): Step {
  const due = dueAt(state);
  if (due === null) return [state, [{ type: "clearTimer" }]];
  return due <= now
    ? refresh(state)
    : [state, [{ type: "setTimer", ms: due - now }]];
}

/** Decides when to refresh. The host runs the effects and reports back. */
export function scheduleRefresh(
  state: SchedulerState,
  event: SchedulerEvent,
  now: number,
): Step {
  const { status } = state;
  /** A refresh is over. */
  const end = (change: Partial<SchedulerState>): Step => {
    const next = {
      ...state,
      isRefreshing: false,
      unsettled: 0,
      endedAt: now,
      ...change,
    };
    return next.isAskedAgain ? refresh(next) : plan(next, now);
  };
  switch (event.type) {
    case "windowChanged":
      return plan({ ...state, window: event.window }, now);
    case "autoRefreshChanged":
      return plan({ ...state, autoRefresh: event.on }, now);
    case "timerFired":
      return plan(state, now);
    case "refreshRequested":
      if (status.state === "rateLimited" && now < Date.parse(status.retryAt))
        return [state, []];
      return state.isRefreshing
        ? [{ ...state, isAskedAgain: true }, []]
        : refresh({ ...state, unsettled: 0 });
    case "refreshed":
      return end({
        status: { state: "ready" },
        limit: event.limit,
        unsettled: event.isSettled ? 0 : state.unsettled + 1,
      });
    case "rateLimited": {
      const retryAt = Math.max(Date.parse(event.retryAt), now + MIN_PAUSE_MS);
      return end({
        status: {
          state: "rateLimited",
          retryAt: new Date(retryAt).toISOString(),
        },
        isAskedAgain: false,
      });
    }
    case "refreshFailed":
      return end({ status: { state: event.state } });
  }
}
