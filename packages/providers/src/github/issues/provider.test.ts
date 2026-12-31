import { createFakeProcess } from "@foreman-app/core";
import { describe, expect, it, vi } from "vitest";
import { graphqlAnswer, profile } from "../gh/fixtures";
import { createGhRunner } from "../gh/runner";
import { githubIssue } from "./fixtures";
import { createTrackerProvider } from "./provider";

const repo = { owner: "tallgrass", name: "ledger-web" };
const setup = (answer: Parameters<typeof createFakeProcess>[0]) => {
  const log = vi.fn();
  const process = createFakeProcess(answer);
  const runner = createGhRunner(process, profile, log);
  return { tracker: createTrackerProvider(runner, profile, log), process };
};

describe("createTrackerProvider", () => {
  it("lists open issues with the total and the next page", async () => {
    const { tracker } = setup(() =>
      graphqlAnswer({
        repository: {
          issues: {
            totalCount: 80,
            pageInfo: { hasNextPage: true, endCursor: "c1" },
            nodes: [githubIssue, null],
          },
        },
      }),
    );

    expect(await tracker.listIssues({ repo })).toMatchObject({
      items: [{ id: "I_ledgerweb239", repo, number: 239 }],
      totalCount: 80,
      nextCursor: "c1",
    });
  });

  it("reads one issue with its text", async () => {
    const { tracker } = setup(() =>
      graphqlAnswer({ repository: { issue: githubIssue } }),
    );

    expect(await tracker.getIssue({ repo, number: 239 })).toMatchObject({
      state: "open",
      body: githubIssue.body,
    });
  });

  it("rejects when the repo cannot be read", async () => {
    const { tracker } = setup(() =>
      graphqlAnswer({ repository: null }, [
        { message: "Could not resolve to a Repository", path: ["repository"] },
      ]),
    );

    await expect(tracker.listIssues({ repo })).rejects.toMatchObject({
      code: "failed",
    });
    await expect(tracker.getIssue({ repo, number: 1 })).rejects.toMatchObject({
      code: "failed",
    });
  });

  it("sends a comment as input, never as an argument", async () => {
    const { tracker, process } = setup(({ args }) =>
      args[0] === "api" ? graphqlAnswer({}) : {},
    );
    await tracker.comment({ repo, number: 239 }, "-b @file");

    expect(process.calls.at(-1)).toMatchObject({
      args: [
        ...["issue", "comment", "239"],
        ...["--repo", "tallgrass/ledger-web", "--body-file", "-"],
      ],
      stdin: "-b @file",
    });
  });

  it("does not comment with another account's login", async () => {
    const { tracker, process } = setup(() =>
      graphqlAnswer({ viewer: { login: "someone-else" } }),
    );

    await expect(
      tracker.comment({ repo, number: 239 }, "Hello"),
    ).rejects.toMatchObject({ code: "notLoggedIn" });
    expect(process.calls).toHaveLength(1);
  });
});
