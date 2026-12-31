import type { JobType } from "../actions";
import type { PrRef } from "../ci";
import type { AgentEvent, HarnessId } from "../harness";
import type { IssueRef } from "../issues";
import type { ProfileId } from "../profiles";
import type { JobSummary } from "./jobs-menu";

export type JobId = string;

/** `blocked` is ADR 0010's `needs_input`, in the word the UI already uses. */
export type JobState = JobSummary["state"];

/** What Fix has to solve. A conflict goes first: checks cannot run on one. */
export type FixTrigger = "mergeConflict" | "checksFailing";

export type JobRequest = {
  /** The job stays pinned to it, whatever profile is active later (ADR 0009). */
  profileId: ProfileId;
  harness: HarnessId;
  /** What the user wants the agent to know besides the target. */
  notes?: string;
} & (
  | { type: "implement"; target: IssueRef }
  | { type: Exclude<JobType, "implement">; target: PrRef }
);

/** A job as it is stored. Times are ISO 8601. */
export type Job = JobRequest & {
  id: JobId;
  /** The title of the PR or issue when the job was made. */
  title: string;
  state: JobState;
  /** The harness's own session, for resuming it. */
  sessionId: string | null;
  pullRequestUrl: string | null;
  createdAt: string;
  startedAt: string | null;
  endedAt: string | null;
  /** Why it stopped, in words for the user. */
  problem: string | null;
  unread: boolean;
};

/** One entry of a job's append-only log. `seq` starts at 1 and has no gaps. */
export interface JobEvent {
  seq: number;
  /** ISO 8601. */
  at: string;
  event: AgentEvent | { t: "state"; state: JobState };
}

/** Runs jobs in the background (ADR 0010). */
export interface JobRunner {
  submit(request: JobRequest): Promise<JobId>;
  cancel(id: JobId): Promise<void>;
  list(): Promise<Job[]>;
  /** The events after `afterSeq`. 0 asks for all of them. */
  events(id: JobId, afterSeq: number): Promise<JobEvent[]>;
}
