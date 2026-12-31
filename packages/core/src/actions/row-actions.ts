import type { Capabilities, RunInfo } from "../model";
import type { TriageRow } from "../triage";
import type { ActionEntry } from "./action-state";

export type JobType = "implement" | "resolveComments" | "codeReview" | "fix";

/** `open` is the link to GitHub, for rows with nothing better to do. */
export type PrimaryAction =
  "fix" | "viewRun" | "quickUpdate" | "markReady" | "merge" | "review" | "open";
export type SecondaryAction = "sendAgent" | "approve";
export type MenuAction =
  "sendAgent" | "viewRun" | "quickUpdate" | "merge" | "fixInCloud";

/** A cloud run cannot be opened unless cloud runs are on, so it is left out. */
function openableRun(
  { pr }: TriageRow,
  { cloudRuns }: Capabilities,
): RunInfo | null {
  const run = pr.latestRun;
  return run?.where === "cloud" && cloudRuns !== "on" ? null : run;
}

const isActive = (run: RunInfo | null) =>
  run?.state === "queued" ||
  run?.state === "running" ||
  run?.state === "blocked";

/**
 * The one main action of a row. There is no locked value: Fix is a local job,
 * so it is the same whatever `cloudRuns` says.
 */
export function primaryAction(
  row: TriageRow,
  capabilities: Capabilities,
): PrimaryAction {
  if (row.role !== "author") return "review";
  const run = openableRun(row, capabilities);
  if (isActive(run)) return "viewRun";
  // A run that ended any other way leaves a Broken PR that needs a new Fix.
  if (row.group === "broken")
    return run?.state === "failed" ? "viewRun" : "fix";
  if (row.pr.isDraft) return "markReady";
  // Before merge: GitHub reports `behind` when it would refuse the merge.
  if (row.pr.mergeState === "behind") return "quickUpdate";
  return row.reason === "readyToMerge" ? "merge" : "open";
}

export function secondaryAction(
  row: TriageRow,
  capabilities: Capabilities,
): SecondaryAction | null {
  if (row.role !== "author") return "approve";
  return row.group === "broken" && !isActive(openableRun(row, capabilities))
    ? "sendAgent"
    : null;
}

/** The overflow items that depend on the row's situation, in display order. */
export function menuItems(
  row: TriageRow,
  capabilities: Capabilities,
  { isNarrow, entry }: { isNarrow: boolean; entry?: ActionEntry },
): MenuAction[] {
  // The row waits for GitHub, or for the refresh that shows what changed.
  if (entry && entry.status !== "failed") return [];

  const primary = primaryAction(row, capabilities);
  const canSendAgent = secondaryAction(row, capabilities) === "sendAgent";
  const run = openableRun(row, capabilities);
  const items: MenuAction[] = [];
  if (canSendAgent && isNarrow) items.push("sendAgent");
  if (run && primary !== "viewRun") items.push("viewRun");
  if (
    row.role === "author" &&
    row.pr.mergeState === "behind" &&
    primary !== "quickUpdate" &&
    !isActive(run)
  )
    items.push("quickUpdate");
  if (row.reason === "readyToMerge") items.push("merge");
  if (canSendAgent && capabilities.cloudRuns === "locked")
    items.push("fixInCloud");
  return items;
}
