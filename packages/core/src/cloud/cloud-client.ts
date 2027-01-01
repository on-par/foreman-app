import type { IssueRef } from "../issues";
import type { Capabilities, RunInfo } from "../model";
import type { Outcome, RepoRef } from "../provider";

/** The service's own answer. The app shows `message` as it is given. */
export interface CloudFailure {
  /** The HTTP status, or null when the service was not reached. */
  status: number | null;
  code: string;
  message: string;
}

export type CloudOutcome<T> = Outcome<T, CloudFailure>;

export interface CloudStatus {
  cloudRuns: Capabilities["cloudRuns"];
  /** A key is stored. The key itself never leaves the main process. */
  connected: boolean;
}

export type CloudRepo = RepoRef;

export interface CloudRun {
  id: string;
  repo: RepoRef;
  issueNumber: number | null;
  title: string;
  state: RunInfo["state"];
  /** ISO 8601, or null while it waits. */
  startedAt: string | null;
  pullRequestUrl: string | null;
}

export interface CloudQueue {
  repo: RepoRef;
  /** In the order they will run. */
  items: readonly { issueNumber: number; title: string }[];
}

export interface CloudRunFilter {
  repo?: RepoRef;
  state?: CloudRun["state"];
}

/** Foreman Cloud, as far as this app uses it (ADR 0015). */
export interface CloudClient {
  repositories(): Promise<CloudOutcome<readonly CloudRepo[]>>;
  queue(repo: RepoRef): Promise<CloudOutcome<CloudQueue>>;
  runs(filter: CloudRunFilter): Promise<CloudOutcome<readonly CloudRun[]>>;
  startRun(issue: IssueRef): Promise<CloudOutcome<CloudRun>>;
  stopRun(runId: string): Promise<CloudOutcome<null>>;
  addToQueue(issue: IssueRef): Promise<CloudOutcome<null>>;
  removeFromQueue(issue: IssueRef): Promise<CloudOutcome<null>>;
}
