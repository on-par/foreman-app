import type { NormalizedPR, Viewer } from "../model";

export type Classification =
  | {
      group: "broken";
      reason: "checksFailing" | "mergeConflict" | "runFailed" | "runBlocked";
    }
  | {
      group: "attention";
      reason:
        | "reviewRequested"
        | "newCommits"
        | "changesRequested"
        | "unresolvedThreads"
        | "readyToMerge"
        | "stale";
    }
  | {
      group: "quiet";
      reason:
        | "ownDraft"
        | "waitingOnReviewers"
        | "waitingOnChecks"
        | "reviewed"
        | "notRequested";
    };

export type GroupName = Classification["group"];
export type Reason = Classification["reason"];

const STALE_MS = 30 * 24 * 60 * 60 * 1000;

export function isStale(pr: NormalizedPR, now: Date): boolean {
  return now.getTime() - Date.parse(pr.updatedAt) >= STALE_MS;
}

/**
 * Approved, or GitHub requires no review and nobody asked for changes. It does
 * not let authors approve their own PR, so a repo with one person has no other
 * way to merge.
 */
export function isReviewDone({
  reviewDecision,
  reviewers,
}: NormalizedPR): boolean {
  if (reviewDecision !== "none") return reviewDecision === "approved";
  return !reviewers.some(
    ({ review }) => review?.verdict === "changesRequested",
  );
}

export function isReadyToMerge(pr: NormalizedPR): boolean {
  return (
    !pr.isDraft &&
    isReviewDone(pr) &&
    (pr.requiredChecks === "passing" || pr.requiredChecks === "none") &&
    pr.mergeState !== "conflict" &&
    pr.mergeState !== "unknown"
  );
}

export function viewerReview(pr: NormalizedPR, viewer: Viewer) {
  return pr.reviewers.find(({ login }) => login === viewer.login)?.review;
}

/** Puts a PR in exactly one group. Rules run in order and the first match wins. */
export function classify(
  pr: NormalizedPR,
  viewer: Viewer,
  now: Date,
): Classification {
  return pr.author.login === viewer.login
    ? classifyOwn(pr, now)
    : classifyOthers(pr, viewer);
}

function classifyOwn(pr: NormalizedPR, now: Date): Classification {
  if (pr.isDraft) return { group: "quiet", reason: "ownDraft" };

  if (pr.requiredChecks === "failing")
    return { group: "broken", reason: "checksFailing" };
  if (pr.mergeState === "conflict")
    return { group: "broken", reason: "mergeConflict" };
  if (pr.latestRun?.state === "failed")
    return { group: "broken", reason: "runFailed" };
  if (pr.latestRun?.state === "blocked")
    return { group: "broken", reason: "runBlocked" };

  if (pr.reviewDecision === "changesRequested")
    return { group: "attention", reason: "changesRequested" };
  if (pr.unresolvedThreads > 0)
    return { group: "attention", reason: "unresolvedThreads" };
  if (isReadyToMerge(pr)) return { group: "attention", reason: "readyToMerge" };
  if (isStale(pr, now)) return { group: "attention", reason: "stale" };

  return {
    group: "quiet",
    reason: isReviewDone(pr) ? "waitingOnChecks" : "waitingOnReviewers",
  };
}

function classifyOthers(pr: NormalizedPR, viewer: Viewer): Classification {
  const review = viewerReview(pr, viewer);
  if (review?.commitSha === pr.headSha)
    return { group: "quiet", reason: "reviewed" };
  if (pr.reviewRequestedFromViewer)
    return { group: "attention", reason: "reviewRequested" };
  if (review) return { group: "attention", reason: "newCommits" };
  return { group: "quiet", reason: "notRequested" };
}
