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
    ...job("fix", 214, "Fix rounding on invoice totals"),
    ...done(108 * SECOND, 0),
    unread: true,
  },
  {
    ...job("resolveComments", 226, "Split the invoice export tests by format"),
    ...done(53 * SECOND, 2),
    unread: true,
  },
  {
    ...job("resolveComments", 221, "Move the payments client to the new API"),
    ...done(30 * SECOND, 2),
  },
  {
    ...job("resolveComments", 219, "Cover the settings readers"),
    ...done(96 * SECOND, 1),
    profile: "mrivera-dev",
  },
  {
    ...job("resolveComments", 217, "Describe how funding works today in tests"),
    ...done(28 * SECOND, 1),
  },
  {
    ...job("codeReview", 231, "Email receipt when a payment clears"),
    ...done(155 * SECOND, 9),
  },
  {
    ...job("resolveComments", 205, "Tests for the retry policy"),
    ...done(86 * SECOND, 1),
  },
  {
    ...job("codeReview", 202, "Fix the flaky start up test"),
    ...done(125 * SECOND, 4),
  },
  {
    ...job("codeReview", 198, "Show the due date on the invoice list"),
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
    ...job("codeReview", 228, "Group payments by customer"),
    state: "queued",
  },
];
