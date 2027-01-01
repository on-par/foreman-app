import type {
  Account,
  CheckRun,
  ChecksState,
  MergeState,
  NormalizedPR,
  Review,
  ReviewDecision,
  Reviewer,
} from "@foreman-app/core";
import { type GitHubActor, toAccount } from "../issues/normalize";

/** The fields the adapter selects on a GraphQL `PullRequest`. */
export interface GitHubPull {
  id: string;
  number: number;
  title: string;
  url: string;
  isDraft: boolean;
  updatedAt: string;
  author: GitHubActor | null;
  repository: { name: string; owner: { login: string } };
  headRefName: string;
  baseRefName: string;
  headRefOid: string;
  additions: number;
  deletions: number;
  totalCommentsCount: number | null;
  mergeable: "MERGEABLE" | "CONFLICTING" | "UNKNOWN";
  mergeStateStatus: string;
  reviewDecision: string | null;
  reviewThreads: { nodes: readonly ({ isResolved: boolean } | null)[] | null };
  reviewRequests: {
    nodes:
      | readonly ({
          /** A team has no login. */
          requestedReviewer: { __typename: string; login?: string } | null;
        } | null)[]
      | null;
  } | null;
  latestReviews: {
    nodes:
      | readonly ({
          state: string;
          commit: { oid: string } | null;
          author: GitHubActor | null;
        } | null)[]
      | null;
  } | null;
  statusCheckRollup: {
    /** `toCheckRuns` reads the nodes. */
    contexts: { pageInfo: { hasNextPage: boolean }; nodes: unknown };
  } | null;
}

const mergeStates: Partial<Record<string, MergeState>> = {
  CLEAN: "clean",
  HAS_HOOKS: "clean",
  BEHIND: "behind",
  DIRTY: "conflict",
  BLOCKED: "blocked",
  UNSTABLE: "unstable",
};
const reviewDecisions: Partial<Record<string, ReviewDecision>> = {
  APPROVED: "approved",
  CHANGES_REQUESTED: "changesRequested",
  REVIEW_REQUIRED: "reviewRequired",
};
/** GitHub answers null when no review is required. A value the app does not know must not look like that. */
const toReviewDecision = (value: string | null): ReviewDecision =>
  value ? (reviewDecisions[value] ?? "reviewRequired") : "none";
const verdicts: Partial<Record<string, Review["verdict"]>> = {
  APPROVED: "approved",
  CHANGES_REQUESTED: "changesRequested",
  COMMENTED: "commented",
  DISMISSED: "dismissed",
};

function toMergeState({ mergeable, mergeStateStatus }: GitHubPull): MergeState {
  if (mergeable === "CONFLICTING") return "conflict";
  if (mergeable === "UNKNOWN") return "unknown";
  return mergeStates[mergeStateStatus] ?? "unknown";
}

/** GitHub also counts a cancelled check as one that did not succeed. */
export function toChecksState(checks: readonly CheckRun[]): ChecksState {
  const has = (...states: CheckRun["state"][]) =>
    checks.some(({ state }) => states.includes(state));
  if (has("failing", "cancelled")) return "failing";
  if (has("pending")) return "pending";
  return checks.length > 0 ? "passing" : "none";
}

/** Requested people have no review: a new request puts their last one aside. */
function toReviewers(pull: GitHubPull, author: Account): Reviewer[] {
  const reviewers = new Map<string, Reviewer>();
  for (const node of pull.latestReviews?.nodes ?? []) {
    const verdict = node && verdicts[node.state];
    if (!node?.author || !verdict || node.author.login === author.login)
      continue;
    reviewers.set(node.author.login, {
      ...toAccount(node.author),
      review: { verdict, commitSha: node.commit?.oid ?? "" },
    });
  }
  for (const node of pull.reviewRequests?.nodes ?? []) {
    const { __typename = "", login } = node?.requestedReviewer ?? {};
    if (login)
      reviewers.set(login, {
        ...toAccount({ __typename, login }),
        review: null,
      });
  }
  return [...reviewers.values()];
}

/** `checks` is null when GitHub could not say, so the PR never looks ready. */
export function normalizePull(
  pull: GitHubPull,
  checks: readonly CheckRun[] | null,
  reviewRequestedFromViewer: boolean,
): NormalizedPR {
  const author = toAccount(pull.author);
  const checksWhere = (isRequired: boolean) =>
    toChecksState(
      checks?.filter((check) => check.isRequired === isRequired) ?? [],
    );
  return {
    id: pull.id,
    repo: { owner: pull.repository.owner.login, name: pull.repository.name },
    number: pull.number,
    title: pull.title,
    url: pull.url,
    author,
    isDraft: pull.isDraft,
    headBranch: pull.headRefName,
    baseBranch: pull.baseRefName,
    headSha: pull.headRefOid,
    additions: pull.additions,
    deletions: pull.deletions,
    commentCount: pull.totalCommentsCount ?? 0,
    unresolvedThreads: (pull.reviewThreads.nodes ?? []).filter(
      (thread) => thread?.isResolved === false,
    ).length,
    reviewDecision: toReviewDecision(pull.reviewDecision),
    reviewers: toReviewers(pull, author),
    reviewRequestedFromViewer,
    requiredChecks: checks ? checksWhere(true) : "pending",
    optionalChecks: checksWhere(false),
    mergeState: toMergeState(pull),
    // GitHub has no cheap count. `mergeState` says whether it is behind at all.
    behindBy: null,
    updatedAt: pull.updatedAt,
    latestRun: null,
  };
}
