import { describe, expect, it } from "vitest";
import { jobsMenu } from "./jobs-menu";
import { moveJob, toJobSummary } from "./machine";
import type { Job } from "./model";

const queued: Job = {
  id: "job-1",
  profileId: "work",
  harness: "fake",
  type: "fix",
  target: {
    repo: { owner: "tallgrass", name: "ledger-web" },
    number: 211,
    headSha: "1".repeat(40),
  },
  title: "Fix rounding",
  state: "queued",
  sessionId: null,
  pullRequestUrl: null,
  createdAt: "2026-12-31T10:00:00.000Z",
  startedAt: null,
  endedAt: null,
  problem: null,
  unread: false,
};
const at = (minute: number) => `2026-12-31T10:0${minute}:00.000Z`;
const started = moveJob(queued, { state: "running" }, at(1)) ?? queued;
const pullRequestUrl = "https://github.com/tallgrass/ledger-web/pull/211";

describe("moveJob", () => {
  it("takes a job from the queue to its end, once", () => {
    const done = moveJob(
      started,
      { state: "succeeded", pullRequestUrl },
      at(3),
    );
    expect(done).toMatchObject({
      state: "succeeded",
      startedAt: at(1),
      endedAt: at(3),
      pullRequestUrl,
      unread: true,
    });
    for (const move of [
      { state: "running" },
      { state: "cancelled" },
      { state: "failed", problem: "late" },
    ] as const)
      expect(moveJob(done ?? started, move, at(4))).toBeNull();
  });

  it("does not let a job finish that never ran", () => {
    expect(
      moveJob(queued, { state: "succeeded", pullRequestUrl }, at(1)),
    ).toBeNull();
  });

  it("keeps the first start when a job goes on after a question", () => {
    const blocked = moveJob(started, { state: "blocked" }, at(2)) ?? started;
    expect(blocked).toMatchObject({ endedAt: null, unread: false });
    expect(moveJob(blocked, { state: "running" }, at(3))?.startedAt).toBe(
      at(1),
    );
  });
});

describe("toJobSummary", () => {
  it("says why a job failed, and how long it took", () => {
    const failed =
      moveJob(started, { state: "failed", problem: "No access." }, at(4)) ??
      started;
    const summary = toJobSummary(failed, "Work");
    expect(summary).toMatchObject({
      state: "failed",
      problem: "No access.",
      elapsedMs: 180_000,
      profile: "Work",
      target: { repo: "ledger-web", number: 211, title: "Fix rounding" },
    });
    expect(jobsMenu([summary]).ended[0]?.finish).toBeNull();
  });

  it("counts no time for a job that was cancelled in the queue", () => {
    const cancelled = moveJob(queued, { state: "cancelled" }, at(5)) ?? queued;
    expect(toJobSummary(cancelled, "Work")).toMatchObject({ elapsedMs: 0 });
  });
});
