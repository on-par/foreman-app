import type { RunInfo } from "./run";

export interface Account {
  login: string;
  isBot: boolean;
}

export interface Viewer {
  login: string;
}

export interface Review {
  verdict: "approved" | "changesRequested" | "commented" | "dismissed";
  commitSha: string;
}

export interface Reviewer extends Account {
  /** The reviewer's latest review, or null when they have not reviewed yet. */
  review: Review | null;
}

export type ReviewDecision =
  "approved" | "changesRequested" | "reviewRequired" | "none";

export type ChecksState = "passing" | "failing" | "pending" | "none";

/** `unknown` is normal right after a push, while the host works it out. */
export type MergeState =
  "clean" | "behind" | "conflict" | "blocked" | "unstable" | "unknown";

/** An open pull request, as every provider adapter returns it (ADR 0007). */
export interface NormalizedPR {
  /** Stable across refreshes. Rows and actions are keyed by it. */
  id: string;
  repo: { owner: string; name: string };
  number: number;
  title: string;
  url: string;
  author: Account;
  isDraft: boolean;
  headBranch: string;
  baseBranch: string;
  headSha: string;
  additions: number;
  deletions: number;
  commentCount: number;
  unresolvedThreads: number;
  reviewDecision: ReviewDecision;
  reviewers: readonly Reviewer[];
  /** Requested directly or through a team the viewer belongs to. */
  reviewRequestedFromViewer: boolean;
  requiredChecks: ChecksState;
  /** Shown on the row, but never makes a PR Broken. */
  optionalChecks: ChecksState;
  mergeState: MergeState;
  /** Commits behind the base branch, or null when the count is not known. */
  behindBy: number | null;
  /** ISO 8601. */
  updatedAt: string;
  latestRun: RunInfo | null;
}
