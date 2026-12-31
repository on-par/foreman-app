import type { Account, RunInfo } from "../model";

export interface IssueRef {
  repo: { owner: string; name: string };
  number: number;
}

/** An agent run linked to an issue by a stored reference (ADR 0010). */
export type IssueRun = RunInfo & {
  /** The PR the run opened, or null when there is none or it is not known. */
  pullRequestUrl: string | null;
};

/** An open issue, as every tracker adapter returns it (ADR 0007). */
export interface NormalizedIssue extends IssueRef {
  /** Stable across refreshes. Rows are keyed by it. */
  id: string;
  title: string;
  url: string;
  author: Account;
  labels: readonly string[];
  assignees: readonly Account[];
  /** ISO 8601. */
  updatedAt: string;
  /** Adapters return null. The host fills it in from its run store. */
  latestRun: IssueRun | null;
}

export interface IssueDetail extends NormalizedIssue {
  state: "open" | "closed";
  /** Markdown from whoever wrote the issue. Never trust it. */
  body: string;
}
