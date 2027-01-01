import {
  createFakeProcess,
  type ProcessResult,
  type Profile,
} from "@foreman-app/core";
import { describe, expect, it, vi } from "vitest";
import { graphqlAnswer, profile } from "../gh/fixtures";
import { createGhRunner } from "../gh/runner";
import type { GitHubPull } from "../pulls/normalise";
import { githubPull } from "../pulls/fixtures";
import { createGitHubActions, type GitHubActionRequest } from "./actions";

const headSha = "2222222bbbb";
const repo = { owner: "tallgrass", name: "ledger-web" };
const pr = { repo, number: 214, headSha };
const on = { profileId: "p1", pr };
const merge: GitHubActionRequest = { ...on, action: "merge" };
const mergeArgs =
  "pr merge 214 --repo tallgrass/ledger-web --squash --match-head-commit 2222222bbbb";

/** The viewer's own PR, ready to merge. */
const ready: Partial<GitHubPull> = {
  author: { __typename: "User", login: "mira-dev" },
  mergeStateStatus: "CLEAN",
  reviewDecision: "APPROVED",
  reviewThreads: { nodes: [] },
};

interface GitHub {
  pull?: Partial<GitHubPull>;
  state?: string;
  login?: string;
  /** How the write ends. */
  write?: Partial<Extract<ProcessResult, { status: "exited" }>>;
}

function setup(
  { pull = ready, state = "OPEN", login = "mira-dev", write = {} }: GitHub,
  as: Pick<Profile, "hostAccount"> = profile,
) {
  const current = { ...githubPull, ...pull };
  const process = createFakeProcess(({ args, stdin = "" }) => {
    if (args[1] === "view")
      return { stdout: JSON.stringify({ ...current, state }) };
    if (args[0] !== "api") return write;
    const viewer = { login };
    if (stdin.includes("query PullDetails"))
      return graphqlAnswer({ viewer, pull0: current });
    const { statusCheckRollup } = current;
    return graphqlAnswer({
      viewer,
      repository: { pullRequest: { statusCheckRollup } },
    });
  });
  const log = vi.fn();
  const runner = createGhRunner(process, as, log);
  const writes = () =>
    process.calls.filter(({ args }) => args[0] !== "api" && args[1] !== "view");
  return { actions: createGitHubActions(runner, as, log), writes, log };
}

describe("merging", () => {
  it("squashes the commit the user saw, once, with the profile's login", async () => {
    const { actions, writes } = setup({});

    expect(await actions.perform(merge)).toEqual({ ok: true });
    expect(writes().map(({ args }) => args)).toEqual([mergeArgs.split(" ")]);
    expect(writes()[0]?.env).toMatchObject({
      GH_CONFIG_DIR: "/data/profiles/p1/gh",
    });
  });

  it("checks without writing", async () => {
    const { actions, writes } = setup({});

    expect(await actions.check(merge)).toEqual({
      ok: true,
      value: { title: "Round totals before export" },
    });
    expect(writes()).toEqual([]);
  });

  it.each<[string, GitHub, object]>([
    [
      "has moved on",
      { pull: { ...ready, headRefOid: "3333333cccc" } },
      { code: "headMoved" },
    ],
    [
      "is not approved",
      { pull: { ...ready, reviewDecision: "REVIEW_REQUIRED" } },
      { code: "refused", reason: "The pull request is not approved yet." },
    ],
    [
      "was merged meanwhile",
      { state: "MERGED" },
      { code: "refused", reason: "The pull request is no longer open." },
    ],
  ])("writes nothing when the PR %s", async (_, github, failure) => {
    const { actions, writes } = setup(github);

    expect(await actions.perform(merge)).toEqual({ ok: false, failure });
    expect(writes()).toEqual([]);
  });

  it("refuses a PR whose agent run failed", async () => {
    const { actions, writes } = setup({});
    const run = { id: "1", where: "local", state: "failed" } as const;

    expect(await actions.perform(merge, run)).toMatchObject({ ok: false });
    expect(writes()).toEqual([]);
  });
});

describe("the account", () => {
  const comment: GitHubActionRequest = {
    profileId: "p1",
    action: "comment",
    target: { repo, number: 97 },
    body: "Thanks",
  };
  const rerun: GitHubActionRequest = {
    profileId: "p1",
    action: "rerunChecks",
    run: { repo, runId: "1001" },
  };
  const refusal = { ok: false, failure: { code: "notPermitted" } };

  it.each([merge, comment, rerun, { ...on, action: "approve" } as const])(
    "never writes $action as another login",
    async (request) => {
      const { actions, writes } = setup({ login: "someone-else" });

      expect(await actions.perform(request)).toEqual(refusal);
      expect(writes()).toEqual([]);
    },
  );

  it("never writes for a profile whose login is not known", async () => {
    const hostAccount = { ...profile.hostAccount, login: undefined };
    const { actions, writes } = setup({}, { hostAccount });

    expect(await actions.perform(rerun)).toEqual(refusal);
    expect(writes()).toEqual([]);
  });
});

describe("the other actions", () => {
  const target = { repo, number: 97 };
  const at214 = "214 --repo tallgrass/ledger-web";
  const at97 = "97 --repo tallgrass/ledger-web";
  const profileId = "p1";

  it.each<[GitHubActionRequest, string, string?]>([
    [{ ...on, action: "updateBranch" }, `pr update-branch ${at214}`],
    [{ ...on, action: "markReady" }, `pr ready ${at214}`],
    [{ ...on, action: "approve" }, `pr review ${at214} --approve`],
    [
      {
        ...on,
        action: "requestReview",
        reviewers: ["tolu-dev", "tallgrass/web"],
      },
      `pr edit ${at214} --add-reviewer tolu-dev,tallgrass/web`,
    ],
    [
      { profileId, action: "comment", target, body: "--help\n$(id)" },
      `issue comment ${at97} --body-file -`,
      "--help\n$(id)",
    ],
    [
      { profileId, action: "close", target, targetKind: "issue" },
      `issue close ${at97}`,
    ],
    [
      { profileId, action: "close", target, targetKind: "pullRequest" },
      `pr close ${at97}`,
    ],
    [
      { profileId, action: "rerunChecks", run: { repo, runId: "1001" } },
      "run rerun 1001 --repo tallgrass/ledger-web --failed",
    ],
  ])("runs one command: %j", async (request, args, stdin) => {
    const { actions, writes } = setup({});

    expect(await actions.perform(request)).toEqual({ ok: true });
    expect(writes()).toHaveLength(1);
    expect(writes()[0]?.args.join(" ")).toBe(args);
    expect(writes()[0]?.stdin).toBe(stdin);
  });

  it("does not approve a commit the user has not seen", async () => {
    const { actions, writes } = setup({ pull: { headRefOid: "3333333cccc" } });

    expect(await actions.perform({ ...on, action: "approve" })).toEqual({
      ok: false,
      failure: { code: "headMoved" },
    });
    expect(writes()).toEqual([]);
  });
});

describe("a write that GitHub refuses", () => {
  const queue =
    "X Pull request tallgrass/ledger-web#214 is not mergeable: the base branch policy prohibits the merge.";

  it.each([
    [queue, { code: "refused", reason: queue }],
    [
      "GraphQL: Head branch was modified. Review and try the merge again. (mergePullRequest)",
      { code: "headMoved" },
    ],
    [
      "GraphQL: mira-dev does not have the correct permissions to execute `MergePullRequest` (mergePullRequest)",
      { code: "notPermitted" },
    ],
    ["Post: dial tcp: i/o timeout", { code: "failed" }],
    ["", { code: "failed" }],
  ])("%j is not tried again", async (stderr, failure) => {
    const { actions, writes, log } = setup({ write: { exitCode: 1, stderr } });

    expect(await actions.perform(merge)).toEqual({ ok: false, failure });
    expect(writes()).toHaveLength(1);
    expect(log).toHaveBeenCalledOnce();
  });
});
