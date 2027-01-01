import { randomUUID } from "node:crypto";
import {
  hasEnded,
  type Job,
  type JobId,
  type JobMove,
  type JobRequest,
  type JobRunner,
  type Log,
  moveJob,
} from "@foreman-app/core";
import { errorCode } from "../../shared/log";
import { answer } from "../store/answer";
import type { JobsRepo, StoredJob } from "../store/jobs-repo";
import { JobProblem, Stopped } from "../workspace/problem";
import type { JobContext } from "./perform";

const INTERRUPTED =
  "Foreman was closed while this job ran. Start the job again.";

export interface RunnerOptions {
  log: Log;
  repo: JobsRepo;
  /** Does the work, and answers with the address of the pull request. */
  perform: (job: StoredJob, context: JobContext) => Promise<string>;
  /** Removes what a job left on disk. It never rejects. */
  cleanUp: (job: Job) => Promise<void>;
  /** What the user calls the target and the profile of a new job. */
  describe: (
    request: JobRequest,
  ) => Promise<Pick<StoredJob, "title" | "profileName" | "login">>;
  onChange: () => void;
  /** The app is closing, and has stopped every command. */
  isClosing: () => boolean;
  onSuccess: (job: Job) => void;
}

/** Runs one job at a time, in the order they came (ADR 0010). */
export function createRunner({
  log,
  repo,
  perform,
  cleanUp,
  describe,
  onChange,
  isClosing,
  onSuccess,
}: RunnerOptions): JobRunner & { start: () => Promise<void> } {
  let running: { id: JobId; controller: AbortController } | null = null;

  /** Keeps the move first, and only then tells anyone. Null when not allowed. */
  const move = (id: JobId, to: JobMove): StoredJob | null => {
    const job = repo.get(id);
    const at = new Date().toISOString();
    const moved = job && moveJob(job, to, at);
    if (!moved) {
      log("warn", "job.move", `NOT_ALLOWED_${to.state}`);
      return null;
    }
    repo.saveState(moved, at);
    onChange();
    return moved;
  };

  const attempt = async (job: StoredJob, { signal }: AbortController) => {
    const onEvent: JobContext["onEvent"] = (event) => {
      repo.append(job.id, event, new Date().toISOString());
      if (event.t !== "session") return;
      const latest = repo.get(job.id);
      if (latest) repo.save({ ...latest, sessionId: event.sessionId });
    };
    try {
      const pullRequestUrl = await perform(job, { signal, onEvent });
      const done = move(job.id, { state: "succeeded", pullRequestUrl });
      if (done) onSuccess(done);
    } catch (error) {
      if (isClosing()) {
        // The next start finds the job still running, and cleans up after it.
        log("debug", "job.run", "CLOSING");
        return;
      }
      if (error instanceof Stopped && signal.aborted) {
        log("debug", "job.run", error.code);
        move(job.id, { state: "cancelled" });
        return;
      }
      const isExpected = error instanceof JobProblem;
      log(isExpected ? "warn" : "error", "job.run", errorCode(error));
      move(job.id, {
        state: "failed",
        problem: isExpected
          ? error.message
          : "Something went wrong in Foreman. Start the job again.",
      });
    } finally {
      if (!isClosing()) await cleanUp(job);
    }
  };

  /** Starts the next job, when none runs. */
  const pump = () => {
    if (running || isClosing()) return;
    const next = repo.list().find(({ state }) => state === "queued");
    const job = next && move(next.id, { state: "running" });
    if (!job) return;
    const controller = new AbortController();
    running = { id: job.id, controller };
    attempt(job, controller)
      .catch((error: unknown) => log("error", "job.run", errorCode(error)))
      .finally(() => {
        running = null;
        pumpSafely();
      });
  };
  /** The database can fail, and that must not end the app. */
  const pumpSafely = () => {
    try {
      pump();
    } catch (error) {
      log("error", "job.next", errorCode(error));
    }
  };

  /** Two agents on one target would only push over each other. */
  const refuseSecond = ({ target }: JobRequest) => {
    const isSame = (job: Job) =>
      !hasEnded(job) &&
      job.target.number === target.number &&
      job.target.repo.owner === target.repo.owner &&
      job.target.repo.name === target.repo.name;
    if (repo.list().some(isSame))
      throw new JobProblem(
        `A job for #${target.number} is already waiting or running.`,
        "ALREADY_ACTIVE",
      );
  };

  return {
    /** Call it once. Jobs that ran when the app closed are over. */
    start: async (): Promise<void> => {
      const lost = repo
        .list()
        .filter((job) => !hasEnded(job) && job.state !== "queued");
      for (const { id } of lost)
        move(id, { state: "interrupted", problem: INTERRUPTED });
      for (const job of lost) await cleanUp(job);
      pumpSafely();
    },

    /** Rejects with `JobProblem` when the job makes no sense. */
    submit: async (request): Promise<JobId> => {
      const about = await describe(request);
      refuseSecond(request);
      const id = randomUUID();
      const at = new Date().toISOString();
      repo.saveState(
        {
          ...request,
          ...about,
          ...{ id, state: "queued", createdAt: at, unread: false },
          ...{ sessionId: null, pullRequestUrl: null, problem: null },
          ...{ startedAt: null, endedAt: null },
        },
        at,
      );
      onChange();
      pumpSafely();
      return id;
    },

    cancel: (id) =>
      answer(() => {
        if (running?.id === id) running.controller.abort();
        else if (repo.get(id)?.state === "queued")
          move(id, { state: "cancelled" });
        else log("debug", "job.cancel", "NOT_ACTIVE");
      }),

    list: () => answer(repo.list),
    events: (id, afterSeq) => answer(() => repo.events(id, afterSeq)),
  };
}
