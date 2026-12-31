import type { NormalizedPR } from "../model";
import type { TriageGroup, TriageRow } from "../triage";

export type ActionFailure =
  /** The PR has commits the user had not seen when they confirmed (ADR 0007). */
  | { code: "headMoved" | "notPermitted" | "failed" }
  /** `reason` is the host's own sentence. */
  | { code: "refused"; reason: string };

export type ActionResult = { ok: true } | { ok: false; failure: ActionFailure };

/** The actions that change something, so the row has to follow them. */
export type TrackedAction =
  "fix" | "sendAgent" | "quickUpdate" | "markReady" | "merge" | "approve";

export type ActionEntry = { action: TrackedAction } & (
  | { status: "pending" | "done" }
  | { status: "failed"; failure: ActionFailure }
);

/** The latest action of each PR, by PR id. */
export type ActionState = Readonly<Record<string, ActionEntry>>;

export type ActionEvent =
  | { type: "started"; prId: string; action: TrackedAction }
  | { type: "finished"; prId: string; result: ActionResult }
  | { type: "dismissed"; prId: string }
  /**
   * Fresh data arrived. `asOf` is the state when it was asked for: an action that
   * finished later is not in the data yet, so its row keeps saying it is done.
   */
  | { type: "refreshed"; asOf: ActionState };

export function actionState(
  state: ActionState,
  event: ActionEvent,
): ActionState {
  if (event.type === "refreshed")
    return Object.fromEntries(
      Object.entries(state).filter(
        ([prId, entry]) =>
          entry.status !== "done" || event.asOf[prId] !== entry,
      ),
    );

  const { [event.prId]: entry, ...others } = state;
  switch (event.type) {
    case "started":
      return {
        ...others,
        [event.prId]: { action: event.action, status: "pending" },
      };
    case "finished": {
      if (entry?.status !== "pending") return state;
      const { action } = entry;
      const { result } = event;
      return {
        ...others,
        [event.prId]: result.ok
          ? { action, status: "done" }
          : { action, status: "failed", failure: result.failure },
      };
    }
    case "dismissed":
      return entry?.status === "failed" ? others : state;
  }
}

/** What a PR looks like once the action works. */
const outcomes: Partial<Record<TrackedAction, Partial<NormalizedPR>>> = {
  quickUpdate: { mergeState: "unknown", behindBy: null },
  markReady: { isDraft: false },
};

/**
 * Shows the outcome of each action before the host confirms it. A failed action
 * shows the original PR again. Rows keep their group and place until a refresh.
 */
export function applyActions(
  groups: readonly TriageGroup[],
  state: ActionState,
): TriageGroup[] {
  const apply = (row: TriageRow): TriageRow => {
    const entry = state[row.pr.id];
    return entry && entry.status !== "failed"
      ? { ...row, pr: { ...row.pr, ...outcomes[entry.action] } }
      : row;
  };
  return groups.map((group) => ({
    ...group,
    rows: group.rows.map(apply),
    visibleRows: group.visibleRows.map(apply),
  }));
}
