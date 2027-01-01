import {
  type ActionRequest,
  type ActionResult,
  fixturePRs,
  type Profile,
} from "@foreman-app/core";
import type { GitHubActions } from "@foreman-app/providers";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ipcContract } from "../../shared/ipc";
import type { Executors } from "./executor";
import { createActions } from "./service";

const repo = { owner: "tallgrass", name: "ledger-web" };
const pr = { repo, number: 214, headSha: "2".repeat(40) };
const merge: ActionRequest = { profileId: "work", action: "merge", pr };
const updateBranch: ActionRequest = { ...merge, action: "updateBranch" };
const fix: ActionRequest = {
  action: "startJob",
  job: { profileId: "work", harness: "fake", type: "fix", target: pr },
};
const profile = (id: string): Profile => ({
  id,
  name: id,
  hostAccount: {
    provider: "github",
    host: "github.com",
    configDir: `/data/${id}`,
    login: id,
  },
  harnessLogins: {},
});

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

function setup(jobs?: Executors<"startJob">) {
  const github = {
    checked: {
      ok: true,
      value: { title: "Round totals" },
    } as Awaited<ReturnType<GitHubActions["check"]>>,
    result: { ok: true } as ActionResult,
  };
  /** Every write, as `login action`. */
  const writes: string[] = [];
  const refreshNow = vi.fn(() => Promise.resolve());
  const log = vi.fn();
  const actions = createActions({
    log,
    profiles: {
      list: () => Promise.resolve([profile("home"), profile("work")]),
    },
    github: { refreshNow, findPullRequest: () => fixturePRs[0] ?? null },
    createGitHub: ({ hostAccount: { login } }) => ({
      check: () => Promise.resolve(github.checked),
      perform: ({ action }) => {
        writes.push(`${login} ${action}`);
        return Promise.resolve(github.result);
      },
    }),
    jobs,
  });
  /** Asks for a merge, and returns the id that confirms it. */
  const askToMerge = async () => {
    const answer = await actions.request(merge, "click");
    if (answer.status !== "confirm") throw new Error("Not asked to confirm");
    ipcContract["actions:request"].result.parse(answer);
    return answer;
  };
  return { actions, askToMerge, github, writes, refreshNow, log };
}

describe("an action that always asks", () => {
  it("runs once, and only after it is confirmed", async () => {
    const { actions, askToMerge, writes, refreshNow } = setup();
    const { confirmationId, summary } = await askToMerge();

    expect(summary).toEqual({
      action: "merge",
      target: { repo, number: 214 },
      title: "Round totals",
      headSha: pr.headSha,
      body: null,
    });
    expect(writes).toEqual([]);

    const [first, second] = await Promise.all([
      actions.confirm(confirmationId),
      actions.confirm(confirmationId),
    ]);
    expect(first).toEqual({ ok: true });
    expect(second).toEqual({ ok: false, failure: { code: "failed" } });
    expect(writes).toEqual(["work merge"]);
    await vi.runAllTimersAsync();
    expect(refreshNow.mock.calls).toEqual([["work"]]);
  });

  it("does not run once it is cancelled, expired or unknown", async () => {
    const { actions, askToMerge, writes } = setup();
    const cancelled = await askToMerge();
    actions.cancel(cancelled.confirmationId);
    const expired = await askToMerge();
    vi.advanceTimersByTime(120_000);

    for (const id of [cancelled.confirmationId, expired.confirmationId, "no"])
      expect(await actions.confirm(id)).toMatchObject({ ok: false });
    expect(writes).toEqual([]);
  });

  it("does not ask when the action cannot run anyway", async () => {
    const { actions, github } = setup();
    github.checked = { ok: false, failure: { code: "headMoved" } };

    expect(await actions.request(merge, "click")).toEqual({
      status: "done",
      result: github.checked,
    });
  });
});

describe("a smaller write", () => {
  it("runs on a click, as the profile the request names", async () => {
    const { actions, writes } = setup();

    expect(await actions.request(updateBranch, "click")).toEqual({
      status: "done",
      result: { ok: true },
    });
    expect(writes).toEqual(["work updateBranch"]);
  });

  it("does not refresh after a failure", async () => {
    const { actions, github, refreshNow } = setup();
    github.result = { ok: false, failure: { code: "refused", reason: "No" } };

    expect(await actions.request(updateBranch, "click")).toEqual({
      status: "done",
      result: github.result,
    });
    await vi.runAllTimersAsync();
    expect(refreshNow).not.toHaveBeenCalled();
  });

  it.each([
    ["a job", updateBranch, "job"],
    ["a removed profile", { ...updateBranch, profileId: "gone" }, "click"],
  ] as const)("does not run for %s", async (_, request, actor) => {
    const { actions, writes } = setup();

    expect(await actions.request(request, actor)).toMatchObject({
      status: "done",
      result: { ok: false },
    });
    expect(writes).toEqual([]);
  });
});

describe("the actions of other areas", () => {
  it("hands a job to its executor, with its profile", async () => {
    const startJob = vi.fn(() => Promise.resolve({ ok: true } as const));
    const { actions } = setup({ startJob });

    expect(await actions.request(fix, "click")).toEqual({
      status: "done",
      result: { ok: true },
    });
    expect(startJob.mock.calls).toEqual([
      [fix, { actor: "click", profile: profile("work") }],
    ]);
  });

  it("shows the executor's title when it has to ask", async () => {
    const startJob = Object.assign(
      () => Promise.resolve({ ok: true } as const),
      { title: () => Promise.resolve("Round totals") },
    );
    const { actions } = setup({ startJob });

    expect(await actions.request(fix, "chat")).toMatchObject({
      status: "confirm",
      summary: { action: "startJob", title: "Round totals" },
    });
  });

  it("fails when no area performs the action", async () => {
    const { actions, log } = setup();

    expect(await actions.request(fix, "click")).toEqual({
      status: "done",
      result: { ok: false, failure: { code: "failed" } },
    });
    expect(log.mock.calls).toEqual([
      ["warn", "action.startJob", "NOT_AVAILABLE"],
    ]);
  });
});
