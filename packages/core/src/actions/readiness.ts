import type { NormalizedPR } from "../model";
import { isReviewDone } from "../triage/classify";

/** The three things a merge depends on, as the PR reports them. */
export interface MergeReadiness {
  /** `count` is 0 when the approval is known but the reviewers are not. */
  review: { ok: boolean; isRequired: boolean; count: number };
  checks: { ok: boolean; state: NormalizedPR["requiredChecks"] };
  conflicts: { ok: boolean; state: "none" | "conflict" | "unknown" };
}

export function mergeReadiness(pr: NormalizedPR): MergeReadiness {
  const { requiredChecks, mergeState } = pr;
  const conflicts =
    mergeState === "conflict" || mergeState === "unknown" ? mergeState : "none";
  return {
    review: {
      ok: isReviewDone(pr),
      isRequired: pr.reviewDecision !== "none",
      count: pr.reviewers.filter(({ review }) => review?.verdict === "approved")
        .length,
    },
    checks: {
      ok: requiredChecks === "passing" || requiredChecks === "none",
      state: requiredChecks,
    },
    conflicts: { ok: conflicts === "none", state: conflicts },
  };
}
