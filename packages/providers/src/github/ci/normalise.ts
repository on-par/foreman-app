import type { Log } from "@foreman-app/core";
import type { CheckRun, CheckState, WorkflowRun } from "./core";

/** GitHub's check conclusions, check statuses and commit status states. */
const states: Readonly<Record<string, CheckState>> = {
  FAILURE: "failing",
  ERROR: "failing",
  TIMED_OUT: "failing",
  STARTUP_FAILURE: "failing",
  ACTION_REQUIRED: "failing",
  CANCELLED: "cancelled",
  SUCCESS: "passing",
  SKIPPED: "skipped",
  NEUTRAL: "skipped",
  EXPECTED: "pending",
  IN_PROGRESS: "pending",
  PENDING: "pending",
  QUEUED: "pending",
  REQUESTED: "pending",
  STALE: "pending",
  WAITING: "pending",
};
const rerunnable = ["FAILURE", "TIMED_OUT"];

/** Reads a nested value, or undefined where the shape is not as expected. */
const at = (value: unknown, ...path: string[]): unknown =>
  path.reduce<unknown>(
    (parent, key) =>
      typeof parent === "object" && parent !== null
        ? (parent as Record<string, unknown>)[key]
        : undefined,
    value,
  );

/** The conclusion once a check or run is over, and its status until then. */
function resultOf(item: unknown): string | undefined {
  const status = at(item, "status");
  const result =
    typeof status === "string" && status.toUpperCase() === "COMPLETED"
      ? at(item, "conclusion")
      : status;
  return typeof result === "string" ? result.toUpperCase() : undefined;
}

const stateOf = (result: unknown): CheckState | undefined =>
  typeof result === "string" && Object.hasOwn(states, result)
    ? states[result]
    : undefined;

/** Any service can set a status link, so only https ones get through. */
const isHttps = (url: unknown): url is string =>
  typeof url === "string" && url.startsWith("https://");

/** `event` is what started the workflow run. */
type RecordedCheck = { check: CheckRun; event: unknown };

function toCheckRun(node: unknown, log: Log): RecordedCheck | null {
  const isStatus = at(node, "__typename") === "StatusContext";
  const id = at(node, "id");
  const name = at(node, isStatus ? "context" : "name");
  const state = stateOf(isStatus ? at(node, "state") : resultOf(node));
  const isRequired = at(node, "isRequired");
  const url = at(node, isStatus ? "targetUrl" : "detailsUrl");
  const run = at(node, "checkSuite", "workflowRun");
  const runId = at(run, "databaseId");
  const workflowName = at(run, "workflow", "name");

  if (
    typeof id !== "string" ||
    typeof name !== "string" ||
    !state ||
    typeof isRequired !== "boolean"
  ) {
    log("warn", `github.ci.check:${String(id)}`, "UNKNOWN_SHAPE");
    return null;
  }
  if (url && !isHttps(url))
    log("warn", `github.ci.check:${id}`, "LOG_URL_REJECTED");
  const workflow =
    typeof runId === "number" && typeof workflowName === "string"
      ? { runId: String(runId), name: workflowName }
      : null;
  const logUrl = isHttps(url) ? url : null;
  return {
    check: { id, name, state, isRequired, workflow, logUrl },
    event: at(run, "event"),
  };
}

/**
 * One event can start a workflow twice on the same commit, and GitHub then
 * lists the checks of both runs. Only those of the newer run count.
 */
function withoutSuperseded(recorded: readonly RecordedCheck[]): CheckRun[] {
  const keyOf = ({ check, event }: RecordedCheck) =>
    JSON.stringify([check.name, check.workflow?.name, event]);
  const runIdOf = ({ check }: RecordedCheck) =>
    Number(check.workflow?.runId ?? 0);
  const newest = new Map<string, number>();
  for (const item of recorded) {
    const key = keyOf(item);
    newest.set(key, Math.max(newest.get(key) ?? 0, runIdOf(item)));
  }
  return recorded
    .filter((item) => runIdOf(item) === newest.get(keyOf(item)))
    .map(({ check }) => check);
}

/**
 * Reads the output of `listChecksArgs`. A check it cannot read is logged and
 * left out. Null means it could not read the output at all, which is not the
 * same as a PR without checks.
 */
export function toCheckRuns(pages: unknown, log: Log): CheckRun[] | null {
  const checks: RecordedCheck[] = [];
  for (const page of Array.isArray(pages) ? pages : [undefined]) {
    const rollup = at(
      page,
      "data",
      "repository",
      "pullRequest",
      "statusCheckRollup",
    );
    // GitHub sends null for a commit without checks.
    if (rollup === null) continue;
    const nodes = at(rollup, "contexts", "nodes");
    if (!Array.isArray(nodes)) {
      log("warn", "github.ci.checks", "UNKNOWN_SHAPE");
      return null;
    }
    checks.push(...nodes.flatMap((node) => toCheckRun(node, log) ?? []));
  }
  return withoutSuperseded(checks);
}

/** Reads the output of `listRunsArgs`, by the same rules as `toCheckRuns`. */
export function toWorkflowRuns(runs: unknown, log: Log): WorkflowRun[] | null {
  if (!Array.isArray(runs)) {
    log("warn", "github.ci.runs", "UNKNOWN_SHAPE");
    return null;
  }
  return runs.flatMap((run: unknown): WorkflowRun[] => {
    const id = at(run, "databaseId");
    const name = at(run, "workflowName");
    const result = resultOf(run);
    const state = stateOf(result);
    const logUrl = at(run, "url");
    if (
      typeof id !== "number" ||
      typeof name !== "string" ||
      !result ||
      !state ||
      !isHttps(logUrl)
    ) {
      log("warn", `github.ci.run:${String(id)}`, "UNKNOWN_SHAPE");
      return [];
    }
    return [
      {
        id: String(id),
        name,
        state,
        isRerunnable: rerunnable.includes(result),
        logUrl,
      },
    ];
  });
}
