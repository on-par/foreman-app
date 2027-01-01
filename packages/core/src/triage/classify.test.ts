import { describe, expect, it } from "vitest";
import type { NormalizedPR, Review } from "../model";
import { classify } from "./classify";
import { fixtureNow, fixtureViewer, makePR } from "./fixtures";

const DAY = 24 * 60 * 60 * 1000;
const daysAgo = (days: number, ms = 0) =>
  new Date(fixtureNow.getTime() - days * DAY + ms).toISOString();
const run = (state: "failed" | "blocked" | "succeeded" | "interrupted") =>
  ({ id: "run-1", where: "local", state }) as const;

const viewerReviewed = (
  commitSha: string,
  verdict: Review["verdict"] = "approved",
): Partial<NormalizedPR> => ({
  reviewers: [
    { login: "ana-dev", isBot: false, review: null },
    {
      login: fixtureViewer.login,
      isBot: false,
      review: { verdict, commitSha },
    },
  ],
});
const ready: Partial<NormalizedPR> = {
  reviewDecision: "approved",
  requiredChecks: "passing",
  mergeState: "clean",
};

const classifyOwn = (overrides: Partial<NormalizedPR>) =>
  classify(
    makePR({
      number: 1,
      author: { login: fixtureViewer.login, isBot: false },
      ...overrides,
    }),
    fixtureViewer,
    fixtureNow,
  );
const classifyOther = (overrides: Partial<NormalizedPR>) =>
  classify(
    makePR({ number: 1, headSha: "latest", ...overrides }),
    fixtureViewer,
    fixtureNow,
  );

describe("the viewer's own PR", () => {
  // Each row also sets the signals of every row after it that can hold at the
  // same time, so the order of the rules is what decides.
  const attention: Partial<NormalizedPR> = {
    reviewDecision: "changesRequested",
    unresolvedThreads: 1,
    updatedAt: daysAgo(40),
  };

  it.each<[string, Partial<NormalizedPR>, string, string]>([
    [
      "required checks failing, before a conflict",
      {
        ...attention,
        requiredChecks: "failing",
        mergeState: "conflict",
        latestRun: run("failed"),
      },
      "broken",
      "checksFailing",
    ],
    [
      "merge conflict, before a failed run",
      { ...attention, mergeState: "conflict", latestRun: run("failed") },
      "broken",
      "mergeConflict",
    ],
    [
      "failed run, before anything in Needs attention",
      { ...attention, latestRun: run("failed") },
      "broken",
      "runFailed",
    ],
    [
      "blocked run, before anything in Needs attention",
      { ...attention, latestRun: run("blocked") },
      "broken",
      "runBlocked",
    ],
    [
      "changes requested, before unresolved threads",
      attention,
      "attention",
      "changesRequested",
    ],
    [
      "unresolved threads, before ready to merge",
      { ...attention, ...ready },
      "attention",
      "unresolvedThreads",
    ],
    [
      "ready to merge, before stale",
      { ...ready, updatedAt: daysAgo(40) },
      "attention",
      "readyToMerge",
    ],
    [
      "no update for exactly 30 days",
      { updatedAt: daysAgo(30) },
      "attention",
      "stale",
    ],
    [
      "no update for just under 30 days",
      { updatedAt: daysAgo(30, 1) },
      "quiet",
      "waitingOnReviewers",
    ],
    [
      "approved while required checks run",
      { ...ready, requiredChecks: "pending" },
      "quiet",
      "waitingOnChecks",
    ],
    [
      "a finished run",
      { latestRun: run("succeeded") },
      "quiet",
      "waitingOnReviewers",
    ],
    [
      "an interrupted run",
      { latestRun: run("interrupted") },
      "quiet",
      "waitingOnReviewers",
    ],
  ])("%s", (_, overrides, group, reason) => {
    expect(classifyOwn(overrides)).toEqual({ group, reason });
  });

  it.each<[string, Partial<NormalizedPR>]>([
    ["failing required checks", { requiredChecks: "failing" }],
    ["a conflict", { mergeState: "conflict" }],
    ["a failed run", { latestRun: run("failed") }],
    ["a blocked run", { latestRun: run("blocked") }],
    ["changes requested", { reviewDecision: "changesRequested" }],
    ["an old update", { updatedAt: daysAgo(40) }],
  ])("stays quiet as a draft with %s", (_, overrides) => {
    expect(classifyOwn({ ...overrides, isDraft: true })).toEqual({
      group: "quiet",
      reason: "ownDraft",
    });
  });

  it("is not Broken when only optional checks fail", () => {
    expect(
      classifyOwn({
        ...ready,
        optionalChecks: "failing",
        mergeState: "unstable",
      }),
    ).toEqual({ group: "attention", reason: "readyToMerge" });
  });

  it("is ready when the repo has no required checks", () => {
    expect(classifyOwn({ ...ready, requiredChecks: "none" }).reason).toBe(
      "readyToMerge",
    );
  });

  it("is ready without an approval when GitHub requires no review", () => {
    const unreviewed = { ...ready, reviewDecision: "none" } as const;
    expect(classifyOwn(unreviewed).reason).toBe("readyToMerge");
    expect(
      classifyOwn({ ...unreviewed, reviewDecision: "reviewRequired" }).reason,
    ).toBe("waitingOnReviewers");
    expect(
      classifyOwn({
        ...unreviewed,
        reviewers: [
          {
            login: "ana-dev",
            isBot: false,
            review: { verdict: "changesRequested", commitSha: "older" },
          },
        ],
      }).reason,
    ).toBe("waitingOnReviewers");
  });

  it("is neither Broken nor ready while the merge state is unknown", () => {
    expect(classifyOwn({ ...ready, mergeState: "unknown" })).toEqual({
      group: "quiet",
      reason: "waitingOnChecks",
    });
  });

  it("is not Broken for being behind its base branch", () => {
    expect(classifyOwn({ mergeState: "behind", behindBy: 3 }).group).toBe(
      "quiet",
    );
  });

  it("never asks authors to review their own PR", () => {
    expect(
      classifyOwn({
        ...viewerReviewed("older", "commented"),
        reviewRequestedFromViewer: true,
      }),
    ).toEqual({ group: "quiet", reason: "waitingOnReviewers" });
  });
});

describe("someone else's PR", () => {
  it.each<[string, Partial<NormalizedPR>, string, string]>([
    [
      "review requested",
      { reviewRequestedFromViewer: true },
      "attention",
      "reviewRequested",
    ],
    [
      "review requested again after new commits",
      { ...viewerReviewed("older"), reviewRequestedFromViewer: true },
      "attention",
      "reviewRequested",
    ],
    [
      "review requested but the latest commit is already reviewed",
      { ...viewerReviewed("latest"), reviewRequestedFromViewer: true },
      "quiet",
      "reviewed",
    ],
    [
      "new commits since the viewer reviewed",
      viewerReviewed("older"),
      "attention",
      "newCommits",
    ],
    [
      "approved by the viewer and unchanged",
      viewerReviewed("latest"),
      "quiet",
      "reviewed",
    ],
    ["not requested", {}, "quiet", "notRequested"],
    [
      "a draft the viewer is asked to review",
      { isDraft: true, reviewRequestedFromViewer: true },
      "attention",
      "reviewRequested",
    ],
  ])("%s", (_, overrides, group, reason) => {
    expect(classifyOther(overrides)).toEqual({ group, reason });
  });

  it.each<[string, Partial<NormalizedPR>]>([
    ["failing required checks", { requiredChecks: "failing" }],
    ["a conflict", { mergeState: "conflict" }],
    ["a failed run", { latestRun: run("failed") }],
    ["changes requested", { reviewDecision: "changesRequested" }],
    ["unresolved threads", { unresolvedThreads: 2 }],
    ["everything ready to merge", ready],
    ["an old update", { updatedAt: daysAgo(40) }],
  ])("is left to its author with %s", (_, overrides) => {
    expect(classifyOther(overrides)).toEqual({
      group: "quiet",
      reason: "notRequested",
    });
  });

  it("follows the same rules when a bot wrote it", () => {
    const author = { login: "code-quality-bot", isBot: true };
    expect(
      classifyOther({ author, reviewRequestedFromViewer: true }).reason,
    ).toBe("reviewRequested");
    expect(classifyOther({ author }).reason).toBe("notRequested");
  });
});

it("follows the author's rules when the viewer is a bot", () => {
  const bot = { login: "code-quality-bot", isBot: true };
  const pr = makePR({ number: 1, author: bot, requiredChecks: "failing" });
  expect(classify(pr, bot, fixtureNow).group).toBe("broken");
});

it("is Broken only for its author", () => {
  const author = { login: fixtureViewer.login, isBot: false };
  const pr = makePR({ number: 1, author, requiredChecks: "failing" });
  expect(classify(pr, fixtureViewer, fixtureNow).group).toBe("broken");
  expect(classify(pr, { login: "ana-dev" }, fixtureNow).group).toBe("quiet");
});
