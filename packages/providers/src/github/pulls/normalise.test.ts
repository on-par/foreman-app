import type { CheckRun, NormalizedPR } from "@foreman-app/core";
import { describe, expect, it } from "vitest";
import { githubPull } from "./fixtures";
import { type GitHubPull, normalizePull } from "./normalise";

const check = (state: CheckRun["state"], isRequired: boolean): CheckRun => ({
  id: "CR_1",
  name: "build",
  state,
  isRequired,
  workflow: null,
  logUrl: null,
});
const normalize = (
  more: Partial<GitHubPull> = {},
  checks: CheckRun[] | null = [],
) => normalizePull({ ...githubPull, ...more }, checks, false);

describe("normalizePull", () => {
  it("maps a GitHub pull request to the shared model", () => {
    expect(
      normalizePull(
        githubPull,
        [check("passing", true), check("failing", false)],
        true,
      ),
    ).toEqual({
      id: "PR_214",
      repo: { owner: "tallgrass", name: "ledger-web" },
      number: 214,
      title: "Round totals before export",
      url: "https://github.com/tallgrass/ledger-web/pull/214",
      author: { login: "tolu-dev", isBot: false },
      isDraft: false,
      headBranch: "round-totals",
      baseBranch: "main",
      headSha: "2222222bbbb",
      additions: 40,
      deletions: 7,
      commentCount: 3,
      unresolvedThreads: 1,
      reviewDecision: "reviewRequired",
      // Asked again, so the old approval no longer counts. The author is none.
      reviewers: [
        { login: "mira-dev", isBot: false, review: null },
        {
          login: "code-quality-bot",
          isBot: true,
          review: { verdict: "changesRequested", commitSha: "2222222bbbb" },
        },
      ],
      reviewRequestedFromViewer: true,
      requiredChecks: "passing",
      optionalChecks: "failing",
      mergeState: "blocked",
      behindBy: null,
      updatedAt: "2026-12-13T14:48:00Z",
      latestRun: null,
    } satisfies NormalizedPR);
  });

  it.each<[GitHubPull["mergeable"], string, NormalizedPR["mergeState"]]>([
    ["MERGEABLE", "BEHIND", "behind"],
    ["CONFLICTING", "DIRTY", "conflict"],
    ["CONFLICTING", "UNKNOWN", "conflict"],
    ["UNKNOWN", "BLOCKED", "unknown"],
    ["MERGEABLE", "CLEAN", "clean"],
    ["MERGEABLE", "SOMETHING_NEW", "unknown"],
  ])("reads %s with %s as %s", (mergeable, mergeStateStatus, expected) => {
    expect(normalize({ mergeable, mergeStateStatus }).mergeState).toBe(
      expected,
    );
  });

  it.each<[CheckRun["state"][], NormalizedPR["requiredChecks"]]>([
    [["passing", "pending", "failing"], "failing"],
    [["passing", "cancelled"], "failing"],
    [["passing", "pending"], "pending"],
    [["passing", "skipped"], "passing"],
    [[], "none"],
  ])("sums up required checks that are %j as %s", (states, expected) => {
    const checks = states.map((state) => check(state, true));

    expect(normalize({}, checks).requiredChecks).toBe(expected);
  });

  it("requires a review unless GitHub says that none is needed", () => {
    expect(normalize({ reviewDecision: null }).reviewDecision).toBe("none");
    expect(normalize({ reviewDecision: "SOMETHING_NEW" }).reviewDecision).toBe(
      "reviewRequired",
    );
  });

  it("never calls checks fine when GitHub could not say", () => {
    expect(normalize({}, null).requiredChecks).toBe("pending");
  });
});
