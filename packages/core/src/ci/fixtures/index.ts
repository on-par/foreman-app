import type { CheckRun, WorkflowRun } from "..";

const repoUrl = "https://github.com/tallgrass/ledger-web";
const tests = { runId: "1002", name: "Tests" };
const lint = { runId: "1001", name: "Lint" };

/** The checks of the failing PR on the main triage screen, in host order. */
export const fixtureCheckRuns: readonly CheckRun[] = [
  {
    id: "check-1",
    name: "lint",
    state: "passing",
    isRequired: true,
    workflow: lint,
    logUrl: `${repoUrl}/actions/runs/1001/job/1`,
  },
  {
    id: "check-2",
    name: "docs preview",
    state: "skipped",
    isRequired: false,
    workflow: lint,
    logUrl: `${repoUrl}/actions/runs/1001/job/2`,
  },
  {
    id: "check-3",
    name: "integration tests",
    state: "failing",
    isRequired: false,
    workflow: tests,
    logUrl: `${repoUrl}/actions/runs/1002/job/3`,
  },
  {
    id: "check-4",
    name: "unit tests",
    state: "failing",
    isRequired: true,
    workflow: tests,
    logUrl: `${repoUrl}/actions/runs/1002/job/4`,
  },
  {
    id: "check-5",
    name: "end-to-end tests",
    state: "cancelled",
    isRequired: false,
    workflow: tests,
    logUrl: `${repoUrl}/actions/runs/1002/job/5`,
  },
  {
    id: "check-6",
    name: "code-quality-bot",
    state: "pending",
    isRequired: false,
    workflow: null,
    logUrl: null,
  },
];

export const fixtureWorkflowRuns: readonly WorkflowRun[] = [
  {
    id: lint.runId,
    name: lint.name,
    state: "passing",
    isRerunnable: false,
    logUrl: `${repoUrl}/actions/runs/1001`,
  },
  {
    id: tests.runId,
    name: tests.name,
    state: "failing",
    isRerunnable: true,
    logUrl: `${repoUrl}/actions/runs/1002`,
  },
];
