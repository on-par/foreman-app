import type {
  ActionFailure,
  JobType,
  MenuAction,
  MergeReadiness,
  PrimaryAction,
  SecondaryAction,
  TrackedAction,
} from "@foreman-app/core";

const actions: Record<
  Exclude<PrimaryAction, "open"> | SecondaryAction | "security",
  string
> = {
  fix: "Fix",
  sendAgent: "Send agent",
  quickUpdate: "Update branch",
  markReady: "Ready for review",
  viewRun: "View run",
  merge: "Merge",
  review: "Review",
  security: "Security",
  approve: "Approve…",
};
const menu: Record<MenuAction, string> = {
  sendAgent: "Send agent",
  viewRun: "View run",
  quickUpdate: "Update branch",
  merge: "Merge…",
  fixInCloud: "Fix in cloud (Locked)",
};
const jobs: Record<JobType, string> = {
  implement: "Implement",
  resolveComments: "Resolve comments",
  codeReview: "Code review",
  fix: "Fix",
};
/** Shown in place of the buttons until a refresh brings the new state. */
const done: Record<TrackedAction, string> = {
  fix: "Fix queued",
  sendAgent: "Job queued",
  quickUpdate: "Branch updated",
  markReady: "Ready for review",
  merge: "Merged",
  approve: "Approved",
};

const cloudNeedsAccount = (product: string) =>
  `Cloud runs need a ${product} account.`;

export const strings = {
  actions,
  menu,
  jobs,
  done,
  openOnGitHub: "Open on GitHub",
  dismiss: "Dismiss",
  failure: (action: TrackedAction, failure: ActionFailure): string => {
    switch (failure.code) {
      case "headMoved":
        return "The PR changed since you looked. Refresh and check again.";
      case "notPermitted":
        return action === "merge"
          ? "You do not have permission to merge this pull request."
          : "You do not have permission to do this.";
      case "refused":
        return action === "merge"
          ? `Not merged: ${failure.reason}`
          : `Not done: ${failure.reason}`;
      case "failed":
        return "That did not work. Try again.";
    }
  },
  dialog: {
    commit: (sha: string) => `Commit ${sha}`,
    cancel: "Cancel",
    tryAgain: "Try again",
    refresh: "Refresh",
  },
  merge: {
    title: "Merge pull request?",
    confirm: "Merge pull request",
    method: "Squash and merge",
    review: ({ ok, isRequired, count }: MergeReadiness["review"]) => {
      if (!ok) return "Not approved yet";
      if (count === 0) return isRequired ? "Approved" : "No review required";
      return `Approved by ${count} ${count === 1 ? "reviewer" : "reviewers"}`;
    },
    checks: ({ state }: MergeReadiness["checks"]) =>
      ({
        passing: "Required checks pass",
        none: "No required checks",
        pending: "Required checks are still running",
        failing: "Required checks are failing",
      })[state],
    conflicts: ({ state }: MergeReadiness["conflicts"], base: string) =>
      ({
        none: `No conflicts with ${base}`,
        conflict: `Conflicts with ${base}`,
        unknown: `GitHub is still checking for conflicts with ${base}`,
      })[state],
  },
  approve: {
    title: "Approve pull request?",
    effect: "Posts an approving review to GitHub",
    confirm: "Approve pull request",
  },
  cloud: {
    title: "Cloud runs",
    needsAccount: cloudNeedsAccount,
    hint: (product: string) =>
      `${cloudNeedsAccount(product)} ${product} fixes the PR while you work on something else.`,
    connect: (product: string) => `Connect ${product}`,
    notNow: "Not now",
  },
};
