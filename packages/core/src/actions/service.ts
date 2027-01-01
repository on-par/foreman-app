import type { PrRef } from "../ci";
import type { NormalizedPR, Viewer } from "../model";
import { classify } from "../triage/classify";
import type { ActionFailure } from "./action-state";
import { type ActionId, type Actor, actionCatalog } from "./catalog";
import { mergeReadiness } from "./readiness";

/** Whether an action may run now, has to be confirmed first, or may not run. */
export type Authorization = "run" | "confirm" | "refused";

/** The catalog's rules for one caller (ADR 0005, 0016). */
export function authorize(
  action: ActionId,
  actor: Actor,
  isAutoApproved = false,
): Authorization {
  const { actors, confirm } = actionCatalog[action];
  if (!actors.includes(actor)) return "refused";
  switch (confirm) {
    case "always":
      return "confirm";
    case "unlessAutoApproved":
      return actor === "click" || isAutoApproved ? "run" : "confirm";
    case "never":
      return "run";
  }
}

const refused = (reason: string): ActionFailure => ({
  code: "refused",
  reason,
});

/** Why an action on the PR the user saw must not run, or null when it may. */
export function pullRequestFailure(
  seen: Pick<PrRef, "headSha">,
  current: { headSha: string; isOpen: boolean },
): ActionFailure | null {
  if (!current.isOpen) return refused("The pull request is no longer open.");
  return current.headSha === seen.headSha ? null : { code: "headMoved" };
}

/** In words for the user. The first one that applies. */
function whyNotReady(pr: NormalizedPR, viewer: Viewer): string {
  const { review, checks, conflicts } = mergeReadiness(pr);
  if (pr.author.login !== viewer.login)
    return "You can only merge your own pull requests here.";
  if (pr.isDraft) return "The pull request is a draft.";
  if (conflicts.state === "conflict")
    return "The pull request has merge conflicts.";
  if (checks.state === "failing") return "Required checks are failing.";
  if (checks.state === "pending") return "Required checks are still running.";
  if (pr.reviewDecision === "changesRequested")
    return "A reviewer requested changes.";
  if (!review.ok) return "The pull request is not approved yet.";
  if (pr.unresolvedThreads > 0)
    return "The pull request has unresolved review threads.";
  if (!conflicts.ok) return "GitHub is still checking for merge conflicts.";
  return "The pull request is not ready to merge.";
}

/**
 * Why a PR must not be merged, or null. Only a row that `classify` calls ready
 * to merge may be (ADR 0007), so `current` has to be freshly read.
 */
export function mergeFailure(
  current: NormalizedPR,
  viewer: Viewer,
  now: Date,
): ActionFailure | null {
  return classify(current, viewer, now).reason === "readyToMerge"
    ? null
    : refused(whyNotReady(current, viewer));
}
