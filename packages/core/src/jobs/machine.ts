import type { JobSummary } from "./jobs-menu";
import type { Job, JobState } from "./model";

/** What may follow each state. A job that ended never changes again (ADR 0010). */
const following: Record<JobState, readonly JobState[]> = {
  queued: ["running", "failed", "cancelled"],
  running: ["blocked", "succeeded", "failed", "cancelled", "interrupted"],
  blocked: ["running", "failed", "cancelled", "interrupted"],
  succeeded: [],
  failed: [],
  cancelled: [],
  interrupted: [],
};

export type JobMove =
  | { state: "running" | "blocked" | "cancelled" }
  | { state: "succeeded"; pullRequestUrl: string }
  /** `problem` says why, in words for the user. */
  | { state: "failed" | "interrupted"; problem: string };

export const hasEnded = ({ state }: Pick<Job, "state">): boolean =>
  following[state].length === 0;

/** The job after the move, or null when the move is not allowed. */
export function moveJob<J extends Job>(
  job: J,
  move: JobMove,
  at: string,
): J | null {
  if (!following[job.state].includes(move.state)) return null;
  const moved: J = { ...job, ...move };
  if (move.state === "running")
    return { ...moved, startedAt: job.startedAt ?? at };
  return hasEnded(moved) ? { ...moved, endedAt: at, unread: true } : moved;
}

/** What the jobs menu shows of a local job. */
export function toJobSummary(job: Job, profile: string): JobSummary {
  const { id, type, target, title, unread, state } = job;
  const base = {
    id,
    type,
    where: "local" as const,
    profile,
    target: { repo: target.repo.name, number: target.number, title },
    unread,
  };
  const startedAt = job.startedAt ?? job.createdAt;
  switch (state) {
    case "queued":
      return { ...base, state };
    case "running":
    case "blocked":
      return { ...base, state, startedAt };
    default: {
      // One that was cancelled in the queue took no time.
      const endedAt = job.startedAt ? job.endedAt : null;
      const elapsedMs = endedAt
        ? Math.max(0, Date.parse(endedAt) - Date.parse(startedAt))
        : 0;
      const problem = job.problem ?? undefined;
      return { ...base, state, elapsedMs, toReview: 0, problem };
    }
  }
}
