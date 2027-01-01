import type { JobType } from "../actions";

interface JobBase {
  id: string;
  type: JobType;
  where: "local" | "cloud";
  /** The name of the profile the job started with and stays pinned to. */
  profile: string;
  /** The PR, or the issue while an Implement job has no PR yet. */
  target: { repo: string; number: number; title: string };
  unread: boolean;
}

/** `blocked` means the job is waiting for an answer from the user. */
export type ActiveJob = JobBase &
  ({ state: "queued" } | { state: "running" | "blocked"; startedAt: string });

export type EndedJob = JobBase & {
  state: "succeeded" | "failed" | "cancelled" | "interrupted";
  elapsedMs: number;
  /** Drafts the user has not accepted or dismissed. */
  toReview: number;
  /** Why it stopped, in words for the user. */
  problem?: string;
};

/** What the jobs menu needs to know about a job. */
export type JobSummary = ActiveJob | EndedJob;

export type FinishMessage =
  "fixPushed" | "commentsResolved" | "reviewFinished" | "prOpened";

const finishMessages: Record<JobType, FinishMessage> = {
  fix: "fixPushed",
  resolveComments: "commentsResolved",
  codeReview: "reviewFinished",
  implement: "prOpened",
};

export interface JobsMenuModel {
  unread: number;
  active: ActiveJob[];
  ended: (EndedJob & { finish: FinishMessage | null })[];
  needsReview: { drafts: number; jobs: number };
}

/** A local run has no check phase after its work is done (ADR 0010). */
function finishMessage({ type, state, where }: EndedJob): FinishMessage | null {
  if (state !== "succeeded") return null;
  return type === "fix" || where === "local" ? finishMessages[type] : null;
}

const isEnded = (job: JobSummary): job is EndedJob => "elapsedMs" in job;

/** Keeps the order of `jobs` within `active` and `ended`. */
export function jobsMenu(jobs: readonly JobSummary[]): JobsMenuModel {
  const ended = jobs.filter(isEnded);
  const withDrafts = ended.filter(({ toReview }) => toReview > 0);
  return {
    unread: jobs.filter(({ unread }) => unread).length,
    active: jobs.filter((job): job is ActiveJob => !isEnded(job)),
    ended: ended.map((job) => ({ ...job, finish: finishMessage(job) })),
    needsReview: {
      drafts: withDrafts.reduce((sum, { toReview }) => sum + toReview, 0),
      jobs: withDrafts.length,
    },
  };
}
