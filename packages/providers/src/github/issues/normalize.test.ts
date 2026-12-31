import { describe, expect, it } from "vitest";
import { githubIssue } from "./fixtures";
import { normalizeIssue, normalizeIssueDetail } from "./normalize";

describe("normalizeIssueDetail", () => {
  it("maps a GitHub issue to the shared model", () => {
    expect(normalizeIssueDetail(githubIssue)).toEqual({
      id: "I_ledgerweb239",
      repo: { owner: "tallgrass", name: "ledger-web" },
      number: 239,
      title: "CSV import drops rows with a trailing comma",
      url: "https://github.com/tallgrass/ledger-web/issues/239",
      author: { login: "tolu-dev", isBot: false },
      labels: ["bug", "imports"],
      assignees: [{ login: "jkim-dev", isBot: false }],
      updatedAt: "2026-12-13T14:48:00Z",
      latestRun: null,
      state: "open",
      body: "Rows that end in `,` are **skipped**.",
    });
  });

  it("knows when an issue was closed", () => {
    const { state } = normalizeIssueDetail({
      ...githubIssue,
      state: "CLOSED",
    });

    expect(state).toBe("closed");
  });
});

describe("normalizeIssue", () => {
  it("marks an issue a bot opened", () => {
    const { author } = normalizeIssue({
      ...githubIssue,
      author: { __typename: "Bot", login: "code-quality-bot" },
    });

    expect(author).toEqual({ login: "code-quality-bot", isBot: true });
  });

  it("keeps an issue whose author is gone and that has no labels", () => {
    const issue = normalizeIssue({
      ...githubIssue,
      author: null,
      labels: null,
    });

    expect(issue.author).toEqual({ login: "ghost", isBot: false });
    expect(issue.labels).toEqual([]);
  });
});
