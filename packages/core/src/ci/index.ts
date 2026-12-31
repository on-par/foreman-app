import type { ActionResult } from "../actions";
import type { NormalizedPR } from "../model";

export { fixtureCheckRuns, fixtureWorkflowRuns } from "./fixtures";

export type CheckState =
  "failing" | "cancelled" | "pending" | "passing" | "skipped";

/** One check on a PR's head commit: a CI job or a status from another service. */
export interface CheckRun {
  id: string;
  name: string;
  state: CheckState;
  /** A failing required check makes the PR Broken. Any other is only shown. */
  isRequired: boolean;
  /** The workflow run it belongs to, or null when another service reports it. */
  workflow: { runId: string; name: string } | null;
  logUrl: string | null;
}

export interface WorkflowRun {
  id: string;
  name: string;
  state: CheckState;
  /** The run is over and has failed jobs to run again. */
  isRerunnable: boolean;
  logUrl: string;
}

export type PrRef = Pick<NormalizedPR, "repo" | "number" | "headSha">;

export interface RunRef {
  repo: NormalizedPR["repo"];
  runId: string;
}

/** What a CI adapter implements (ADR 0007). */
export interface CiProvider {
  listChecks(pr: PrRef): Promise<CheckRun[]>;
  listRuns(pr: PrRef): Promise<WorkflowRun[]>;
  /** Runs only the failed jobs again. Absent when the host cannot do it. */
  rerun?(run: RunRef): Promise<ActionResult>;
}
