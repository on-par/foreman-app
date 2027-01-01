import { describe, expect, it } from "vitest";
import type { NormalizedPR } from "../model";
import { fixtureNow, fixtureViewer, makePR } from "../triage/fixtures";
import type { WriteActionId } from "./catalog";
import { authorize, mergeFailure, pullRequestFailure } from "./service";

describe("authorize", () => {
  it.each<WriteActionId>([
    "merge",
    "close",
    "comment",
    "approve",
    "startCloudRun",
    "removeFromCloudQueue",
  ])("always asks before %s, even when it is auto-approved", (action) => {
    expect(authorize(action, "click", true)).toBe("confirm");
    expect(authorize(action, "chat", true)).toBe("confirm");
  });

  it("takes a click as the approval of a smaller write", () => {
    expect(authorize("updateBranch", "click")).toBe("run");
    expect(authorize("updateBranch", "chat")).toBe("confirm");
    expect(authorize("updateBranch", "chat", true)).toBe("run");
  });

  it("lets a job read but never write", () => {
    expect(authorize("listChecks", "job")).toBe("run");
    expect(authorize("updateBranch", "job", true)).toBe("refused");
    expect(authorize("merge", "job", true)).toBe("refused");
  });
});

describe("pullRequestFailure", () => {
  const seen = { headSha: "a" };

  it("accepts only the open commit that the user saw", () => {
    expect(pullRequestFailure(seen, { headSha: "a", isOpen: true })).toBeNull();
    expect(pullRequestFailure(seen, { headSha: "b", isOpen: true })).toEqual({
      code: "headMoved",
    });
    expect(
      pullRequestFailure(seen, { headSha: "a", isOpen: false }),
    ).toMatchObject({ code: "refused" });
  });
});

describe("mergeFailure", () => {
  const check = (overrides: Partial<NormalizedPR>) =>
    mergeFailure(
      makePR({
        number: 1,
        author: { ...fixtureViewer, isBot: false },
        reviewDecision: "approved",
        mergeState: "clean",
        ...overrides,
      }),
      fixtureViewer,
      fixtureNow,
    );

  it("allows a PR that is ready to merge", () => {
    expect(check({})).toBeNull();
    expect(check({ requiredChecks: "none" })).toBeNull();
    expect(check({ reviewDecision: "none" })).toBeNull();
  });

  it.each<[string, Partial<NormalizedPR>]>([
    ["your own", { author: { login: "jkim-dev", isBot: false } }],
    ["draft", { isDraft: true }],
    ["merge conflicts", { mergeState: "conflict" }],
    ["checks are failing", { requiredChecks: "failing" }],
    ["checks are still running", { requiredChecks: "pending" }],
    ["requested changes", { reviewDecision: "changesRequested" }],
    [
      "requested changes",
      {
        reviewDecision: "none",
        reviewers: [
          {
            login: "ana-dev",
            isBot: false,
            review: { verdict: "changesRequested", commitSha: "older" },
          },
        ],
      },
    ],
    ["not approved", { reviewDecision: "reviewRequired" }],
    ["unresolved", { unresolvedThreads: 1 }],
    ["still checking", { mergeState: "unknown" }],
    ["not ready", { latestRun: { id: "1", where: "local", state: "failed" } }],
  ])("refuses, and says %s", (reason, overrides) => {
    expect(check(overrides)).toEqual({
      code: "refused",
      reason: expect.stringContaining(reason) as string,
    });
  });
});
