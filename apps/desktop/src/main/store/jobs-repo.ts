import type { DatabaseSync } from "node:sqlite";
import type { Job, JobEvent, JobId, Log } from "@foreman-app/core";
import { z } from "zod";
import { ipcContract } from "../../shared/ipc";
import { transaction } from "./database";
import { readJson } from "./json";

export type StoredJob = Job & {
  /** What the profile was called when the job was made. */
  profileName: string;
  /** Its GitHub account at that time. The job runs as no other one (ADR 0009). */
  login?: string;
};

export type JobsRepo = ReturnType<typeof createJobsRepo>;

const text = z.string();
const shared = {
  id: text,
  profileId: text,
  profileName: text,
  login: text.optional(),
  harness: text,
  notes: text.optional(),
  title: text,
  state: z.enum([
    "queued",
    "running",
    "blocked",
    "succeeded",
    "failed",
    "cancelled",
    "interrupted",
  ]),
  sessionId: text.nullable(),
  pullRequestUrl: text.nullable(),
  createdAt: text,
  startedAt: text.nullable(),
  endedAt: text.nullable(),
  problem: text.nullable(),
  unread: z.boolean(),
};
const issue = {
  repo: z.object({ owner: text, name: text }),
  number: z.number(),
};
const schema: z.ZodType<StoredJob> = z.discriminatedUnion("type", [
  z.object({
    ...shared,
    type: z.literal("implement"),
    target: z.object(issue),
  }),
  z.object({
    ...shared,
    type: z.enum(["fix", "resolveComments", "codeReview"]),
    target: z.object({ ...issue, headSha: text }),
  }),
]);
const eventSchema = ipcContract["jobs:events"].result;

/** Jobs and their event logs. It answers at once, so a change is kept before it counts. */
export function createJobsRepo(db: DatabaseSync, log: Log) {
  const upsert = db.prepare(
    `INSERT INTO jobs (id, value) VALUES (?, ?)
     ON CONFLICT (id) DO UPDATE SET value = excluded.value`,
  );
  const select = db.prepare("SELECT value FROM jobs ORDER BY rowid");
  const selectOne = db.prepare("SELECT value FROM jobs WHERE id = ?");
  const insertEvent = db.prepare(
    `INSERT INTO job_events (job_id, seq, at, event)
     SELECT ?, coalesce(max(seq), 0) + 1, ?, ? FROM job_events WHERE job_id = ?`,
  );
  const selectEvents = db.prepare(
    "SELECT seq, at, event FROM job_events WHERE job_id = ? AND seq > ? ORDER BY seq",
  );

  const read = (value: unknown) => readJson(value, schema, log, "jobs.read");
  const save = (job: StoredJob): void => {
    upsert.run(job.id, JSON.stringify(job));
  };
  const append = (id: JobId, event: JobEvent["event"], at: string): void => {
    insertEvent.run(id, at, JSON.stringify(event), id);
  };

  return {
    /** Oldest first. */
    list: (): StoredJob[] =>
      select.all().flatMap((row) => read(row.value) ?? []),
    get: (id: JobId): StoredJob | null => {
      const row = selectOne.get(id);
      return row ? read(row.value) : null;
    },
    /** Changes a job without changing its state. */
    save,
    /** Keeps a job in its new state, with that state in its log. */
    saveState: (job: StoredJob, at: string): void => {
      transaction(db, () => {
        save(job);
        append(job.id, { t: "state", state: job.state }, at);
      });
    },
    append,
    events: (id: JobId, afterSeq: number): JobEvent[] =>
      selectEvents
        .all(id, afterSeq)
        .flatMap(
          ({ seq, at, event }) =>
            readJson(
              `[{"seq":${Number(seq)},"at":${JSON.stringify(at)},"event":${String(event)}}]`,
              eventSchema,
              log,
              "jobs.events",
            ) ?? [],
        ),
  };
}
