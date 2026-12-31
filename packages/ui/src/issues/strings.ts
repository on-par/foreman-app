import type { ActionFailure, IssueDetail } from "@foreman-app/core";
import { duration } from "../triage/strings";

const state: Record<IssueDetail["state"], string> = {
  open: "Open",
  closed: "Closed",
};

export const strings = {
  issues: "Issues",
  heading: "Open issues",
  repo: (name: string) => `Repository: ${name}`,
  count: (n: number, repo: string) =>
    `${n} open ${n === 1 ? "issue" : "issues"} in ${repo}`,
  loading: "Loading from GitHub",
  problems: {
    load: "Could not load the issues. Refresh to try again.",
    open: "Could not open the issue. Try again.",
  },
  search: "Filter by title, label, assignee…",
  refresh: "Refresh",
  empty: "Nothing open",
  emptyBody: (repo: string) => `Every issue in ${repo} is closed.`,
  noMatches: "No issues match.",
  clearFilter: "Clear filter",
  columns: {
    issue: "Issue",
    assignees: "Assignees",
    status: "Agent status",
    updated: "Updated",
  },
  by: (author: string) => `by ${author}`,
  none: "None",
  ago: (ms: number) => `${duration(ms)} ago`,
  status: {
    prOpened: "PR opened",
    queued: "Queued",
    failed: "Failed",
  },
  detail: {
    openInGitHub: "Open in GitHub",
    state,
    opened: (ageMs: number) =>
      `opened this issue, updated ${duration(ageMs)} ago`,
    noBody: "No description provided.",
    labels: "Labels",
    noLabels: "None yet",
    assignees: "Assignees",
    noAssignees: "No one",
    status: "Agent status",
    notStarted: "Not started",
  },
  comment: {
    heading: "Add a comment",
    placeholder: "Leave a comment (Markdown)",
    attach: "Attach files",
    attachLimit: "Images and videos, 9 MB in all",
    submit: "Comment",
  },
  implement: {
    title: (harness: string) => `Implement with ${harness}`,
    body: (issue: number) =>
      `The agent works in a fresh checkout of the default branch, commits the changes, and opens a PR that closes #${issue}.`,
    notes: "Notes for the agent (optional)",
    busy: "An agent is already on this issue.",
  },
  failure: (failure: ActionFailure): string => {
    switch (failure.code) {
      case "notPermitted":
        return "You do not have permission to do this.";
      case "refused":
        return `GitHub refused: ${failure.reason}`;
      case "headMoved":
      case "failed":
        return "That did not work. Try again.";
    }
  },
};
