import type { FinishMessage, JobSummary, JobType } from "@foreman-app/core";
import { strings as actionStrings } from "../actions/strings";

const types: Record<JobType, string> = actionStrings.jobs;

const states: Record<JobSummary["state"], string> = {
  queued: "queued",
  running: "running",
  blocked: "needs an answer",
  succeeded: "done",
  failed: "failed",
  cancelled: "cancelled",
  interrupted: "interrupted",
};

const finish: Record<FinishMessage, string> = {
  fixPushed: "Fix pushed. Review the PR.",
  commentsResolved: "Comments resolved. See the PR.",
  reviewFinished: "Review finished. See the PR.",
  prOpened: "Run finished, PR opened. Review the PR.",
};

const count = (n: number, noun: string) => `${n} ${noun}${n === 1 ? "" : "s"}`;

export const strings = {
  title: "Jobs",
  markAllRead: "Mark all read",
  active: "Active",
  needsReview: "Needs review",
  totals: ({ drafts, jobs }: { drafts: number; jobs: number }) =>
    `${count(drafts, "draft")} across ${count(jobs, "job")}`,
  cancel: "Cancel",
  cancelJob: (type: JobType, number: number) =>
    `Cancel ${types[type]} on #${number}`,
  empty: "No jobs yet.",
  types,
  states,
  finish,
  toReview: (n: number) => `${n} to review`,
  startedAs: (profile: string) => `Started as ${profile}`,
  showHistory: (n: number) => `Show history (${n})`,
  /** "53s", "1m 48s" or "1h 4m". */
  elapsed: (ms: number) => {
    const seconds = Math.max(0, Math.floor(ms / 1000));
    const minutes = Math.floor(seconds / 60);
    if (minutes === 0) return `${seconds}s`;
    if (minutes < 60) return `${minutes}m ${seconds % 60}s`;
    return `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
  },
};
