import { describe, expect, it, vi } from "vitest";
import {
  checksRecording,
  pendingRecording,
  runsRecording,
  statusRecording,
} from "./fixtures";
import { toCheckRuns, toWorkflowRuns } from "./normalise";

const repoUrl = "https://github.com/tallgrass/ledger-web";
const page = (...nodes: unknown[]) => ({
  data: {
    repository: {
      pullRequest: { statusCheckRollup: { contexts: { nodes } } },
    },
  },
});
const status = (more: object) => ({
  __typename: "StatusContext",
  id: "SC_1",
  context: "license",
  state: "SUCCESS",
  targetUrl: null,
  isRequired: false,
  ...more,
});
const job = (runId: number, conclusion: string) => ({
  __typename: "CheckRun",
  id: `CR_${runId}_${conclusion}`,
  name: "build",
  status: "COMPLETED",
  conclusion,
  detailsUrl: null,
  isRequired: true,
  checkSuite: {
    workflowRun: {
      databaseId: runId,
      event: "pull_request",
      workflow: { name: "Tests" },
    },
  },
});

describe("toCheckRuns", () => {
  it("reads the state, the required flag and the log link of each check", () => {
    const log = vi.fn();
    const checks = toCheckRuns(checksRecording, log);

    expect(
      checks?.map(({ name, state, isRequired }) => [name, state, isRequired]),
    ).toEqual([
      ["lint", "passing", false],
      ["build (ubuntu-latest)", "passing", true],
      ["build (windows-latest)", "failing", true],
      ["integration-tests (ubuntu-latest)", "passing", false],
      ["ready-for-review", "skipped", false],
      ["code-scan", "passing", false],
    ]);
    expect(checks?.[2]).toEqual({
      id: "CR_3",
      name: "build (windows-latest)",
      state: "failing",
      isRequired: true,
      workflow: { runId: "1002", name: "Unit and Integration Tests" },
      logUrl: `${repoUrl}/actions/runs/1002/job/1010`,
    });
    expect(checks?.at(-1)?.workflow).toBeNull();
    expect(log).not.toHaveBeenCalled();
  });

  it("keeps the newer run when a workflow ran twice", () => {
    const checks = toCheckRuns(checksRecording, vi.fn());

    expect(
      checks?.filter(({ name }) => name === "ready-for-review"),
    ).toMatchObject([{ workflow: { runId: "1005" } }]);
  });

  it("keeps both jobs of one run that share a name", () => {
    const pages = [
      page(job(2, "FAILURE"), job(2, "SUCCESS"), job(1, "FAILURE")),
    ];

    expect(toCheckRuns(pages, vi.fn())?.map(({ id }) => id)).toEqual([
      "CR_2_FAILURE",
      "CR_2_SUCCESS",
    ]);
  });

  it("reads running and queued checks as pending", () => {
    expect(
      toCheckRuns(pendingRecording, vi.fn())?.map(({ state }) => state),
    ).toEqual(["pending", "pending"]);
  });

  it("reads statuses from services outside GitHub Actions", () => {
    expect(toCheckRuns(statusRecording, vi.fn())).toEqual([
      {
        id: "SC_10",
        name: "license",
        state: "failing",
        isRequired: true,
        workflow: null,
        logUrl: "https://ci.tallgrass.example/license/214",
      },
      {
        id: "SC_11",
        name: "merge-queue",
        state: "pending",
        isRequired: false,
        workflow: null,
        logUrl: "https://ci.tallgrass.example/queue/214",
      },
    ]);
  });

  it("joins the checks of every page", () => {
    const pages = [
      page(status({ context: "first" })),
      page(status({ context: "second" })),
    ];

    expect(toCheckRuns(pages, vi.fn())?.map(({ name }) => name)).toEqual([
      "first",
      "second",
    ]);
  });

  it.each([
    ["a new state", status({ id: "SC_2", state: "MYSTERY" })],
    ["a missing name", status({ id: "SC_2", context: undefined })],
    ["a missing required flag", status({ id: "SC_2", isRequired: null })],
  ])("logs a check with %s and keeps the others", (_, odd) => {
    const log = vi.fn();

    expect(
      toCheckRuns([page(odd, status({}))], log)?.map(({ id }) => id),
    ).toEqual(["SC_1"]);
    expect(log.mock.calls).toEqual([
      ["warn", "github.ci.check:SC_2", "UNKNOWN_SHAPE"],
    ]);
  });

  it("drops a log link that is not https", () => {
    const log = vi.fn();
    const node = status({ targetUrl: "javascript:alert(1)" });

    expect(toCheckRuns([page(node)], log)).toMatchObject([{ logUrl: null }]);
    expect(log.mock.calls).toEqual([
      ["warn", "github.ci.check:SC_1", "LOG_URL_REJECTED"],
    ]);
  });

  it("tells a commit without checks from output it cannot read", () => {
    const log = vi.fn();
    const none = {
      data: { repository: { pullRequest: { statusCheckRollup: null } } },
    };

    expect(toCheckRuns([none], log)).toEqual([]);
    expect(log).not.toHaveBeenCalled();

    expect(toCheckRuns({ message: "Not Found" }, log)).toBeNull();
    expect(toCheckRuns([{ data: null }], log)).toBeNull();
    expect(log.mock.calls).toEqual([
      ["warn", "github.ci.checks", "UNKNOWN_SHAPE"],
      ["warn", "github.ci.checks", "UNKNOWN_SHAPE"],
    ]);
  });
});

describe("toWorkflowRuns", () => {
  it("reads each run, and offers a re-run only for the failed one", () => {
    const runs = toWorkflowRuns(runsRecording, vi.fn());

    expect(runs?.map(({ id, state }) => [id, state])).toEqual([
      ["1005", "skipped"],
      ["1004", "passing"],
      ["1003", "passing"],
      ["1001", "passing"],
      ["1002", "failing"],
    ]);
    expect(runs?.filter(({ isRerunnable }) => isRerunnable)).toEqual([
      {
        id: "1002",
        name: "Unit and Integration Tests",
        state: "failing",
        isRerunnable: true,
        logUrl: `${repoUrl}/actions/runs/1002`,
      },
    ]);
  });

  it("logs what it cannot read", () => {
    const log = vi.fn();

    expect(toWorkflowRuns([{ databaseId: 7 }], log)).toEqual([]);
    expect(toWorkflowRuns("nothing", log)).toBeNull();
    expect(log.mock.calls).toEqual([
      ["warn", "github.ci.run:7", "UNKNOWN_SHAPE"],
      ["warn", "github.ci.runs", "UNKNOWN_SHAPE"],
    ]);
  });
});
