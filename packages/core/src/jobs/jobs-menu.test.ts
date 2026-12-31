import { describe, expect, it } from "vitest";
import { fixtureActiveJobs, fixtureEndedJobs } from "./fixtures";
import { type EndedJob, jobsMenu } from "./jobs-menu";

const ended = (overrides: Partial<EndedJob>): EndedJob => ({
  id: "job-1",
  type: "fix",
  where: "local",
  state: "succeeded",
  profile: "tallgrass",
  target: { repo: "ledger-web", number: 1, title: "Fix rounding" },
  unread: false,
  elapsedMs: 1000,
  toReview: 0,
  ...overrides,
});

describe("jobsMenu", () => {
  it("counts drafts, and only the jobs that have some", () => {
    const { needsReview } = jobsMenu([
      ended({ toReview: 2 }),
      ended({ toReview: 0 }),
      ended({ toReview: 9 }),
    ]);
    expect(needsReview).toEqual({ drafts: 11, jobs: 2 });
  });

  it("counts unread jobs whether or not they have ended", () => {
    const active = fixtureActiveJobs.map((job) => ({ ...job, unread: true }));
    const { unread } = jobsMenu([
      ...active,
      ended({ unread: true }),
      ended({ unread: false }),
    ]);
    expect(unread).toBe(active.length + 1);
  });

  it("keeps active jobs apart from ended ones, in the given order", () => {
    const menu = jobsMenu([
      ...fixtureEndedJobs.slice(0, 2),
      ...fixtureActiveJobs,
      ...fixtureEndedJobs.slice(2),
    ]);
    const ids = (jobs: { id: string }[]) => jobs.map(({ id }) => id);
    expect(ids(menu.active)).toEqual(ids(fixtureActiveJobs));
    expect(ids(menu.ended)).toEqual(ids(fixtureEndedJobs));
  });

  it.each([
    ["fix", "local", "fixPushed"],
    ["fix", "cloud", "fixPushed"],
    ["implement", "local", "prOpened"],
    ["resolveComments", "local", "commentsResolved"],
    ["codeReview", "local", "reviewFinished"],
    ["implement", "cloud", null],
  ] as const)("a finished %s run (%s) says %s", (type, where, finish) => {
    expect(jobsMenu([ended({ type, where })]).ended[0]?.finish).toBe(finish);
  });

  it.each(["failed", "cancelled", "interrupted"] as const)(
    "a %s job does not say it finished",
    (state) => {
      expect(jobsMenu([ended({ state })]).ended[0]?.finish).toBeNull();
    },
  );
});
