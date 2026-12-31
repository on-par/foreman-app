import { expect, it } from "vitest";
import type { NormalizedPR } from "../model";
import { makePR } from "../triage/fixtures";
import { mergeReadiness } from "./readiness";

const pr = (overrides: Partial<NormalizedPR>) =>
  mergeReadiness(
    makePR({
      number: 1,
      reviewDecision: "approved",
      mergeState: "clean",
      ...overrides,
    }),
  );
const failed = (overrides: Partial<NormalizedPR>) =>
  Object.entries(pr(overrides))
    .filter(([, line]) => !(line as { ok: boolean }).ok)
    .map(([name]) => name);

it("passes an approved PR with green or no required checks", () => {
  expect(failed({ requiredChecks: "passing" })).toEqual([]);
  expect(failed({ requiredChecks: "none" })).toEqual([]);
});

it("fails exactly the line that is not ready", () => {
  expect(failed({ reviewDecision: "changesRequested" })).toEqual(["review"]);
  expect(failed({ requiredChecks: "failing" })).toEqual(["checks"]);
  expect(failed({ requiredChecks: "pending" })).toEqual(["checks"]);
  expect(failed({ mergeState: "conflict" })).toEqual(["conflicts"]);
  expect(failed({ mergeState: "unknown" })).toEqual(["conflicts"]);
});

it("counts the reviewers whose latest review approves", () => {
  const review = (login: string, verdict: "approved" | "commented") => ({
    login,
    isBot: false,
    review: { verdict, commitSha: "head-1" },
  });

  expect(
    pr({
      reviewers: [
        review("jkim-dev", "approved"),
        review("tolu-dev", "approved"),
        review("ana-dev", "commented"),
      ],
    }).review.count,
  ).toBe(2);
});
