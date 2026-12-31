import type { JobType } from "../../actions";
import { fixtureNow } from "../../triage/fixtures";
import type { ActiveJob, EndedJob } from "../jobs-menu";

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const ago = (ms: number) => new Date(fixtureNow.getTime() - ms).toISOString();

const job = (type: JobType, number: number, title: string) => ({
  id: `job-${number}`,
  type,
  where: "local" as const,
  profile: "tallgrass",
  target: { repo: "ledger-web", number, title },
  unread: false,
});
const done = (elapsedMs: number, toReview: number) => ({
  state: "succeeded" as const,
  elapsedMs,
  toReview,
});

/** 24 drafts across 8 jobs, and a Fix that leaves no drafts. */
export const fixtureEndedJobs: EndedJob[] = [
  {
    ...job("fix", 214, "Fix rounding in report totals"),
    ...done(108 * SECOND, 0),
    unread: true,
  },
  {
    ...job("resolveComments", 226, "Add an audit log to exports"),
    ...done(53 * SECOND, 2),
    unread: true,
  },
  {
    ...job("resolveComments", 221, "Round the chart axis labels"),
    ...done(30 * SECOND, 2),
  },
  {
    ...job("resolveComments", 229, "Sort saved views by name"),
    ...done(96 * SECOND, 1),
    profile: "mrivera-dev",
  },
  {
    ...job("resolveComments", 217, "Shorten long category names"),
    ...done(28 * SECOND, 1),
  },
  {
    ...job("codeReview", 231, "Send a digest when an export finishes"),
    ...done(155 * SECOND, 9),
  },
  {
    ...job("resolveComments", 205, "Show the report date in the header"),
    ...done(86 * SECOND, 1),
  },
  {
    ...job("codeReview", 202, "Remember the selected currency"),
    ...done(125 * SECOND, 4),
  },
  {
    ...job("codeReview", 198, "Add a print layout for reports"),
    ...done(64 * MINUTE, 4),
  },
];

export const fixtureActiveJobs: ActiveJob[] = [
  {
    ...job("fix", 209, "Empty state for the reports tab"),
    state: "running",
    startedAt: ago(6 * MINUTE),
  },
  {
    ...job("implement", 42, "Export the ledger as CSV"),
    state: "blocked",
    startedAt: ago(12 * MINUTE),
  },
  {
    ...job("codeReview", 218, "Translate export emails"),
    state: "queued",
  },
];
