import type { ActionFailure } from "@foreman-app/core";
import type { CheckState } from "./core";

const states: Record<CheckState, string> = {
  failing: "Failing",
  cancelled: "Cancelled",
  pending: "Pending",
  passing: "Passing",
  skipped: "Skipped",
};

export const strings = {
  title: "Checks",
  states,
  required: "Required",
  viewLogs: "View logs",
  viewLogsOf: (check: string) => `View logs for ${check}`,
  viewFailed: "View failed checks",
  rerun: "Re-run failed checks",
  rerunStarted: "Re-run started. The list changes at the next refresh.",
  close: "Close",
  loading: "Loading checks",
  empty: "No checks on this commit.",
  loadFailed: "Could not load the checks.",
  tryAgain: "Try again",
  failure: (failure: ActionFailure): string => {
    switch (failure.code) {
      case "headMoved":
        return "The PR changed since you looked. Refresh and check again.";
      case "notPermitted":
        return "You do not have permission to re-run these checks.";
      case "refused":
        return `GitHub refused the re-run: ${failure.reason}`;
      case "failed":
        return "The re-run did not start. Try again.";
    }
  },
};
