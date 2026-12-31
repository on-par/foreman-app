import { describe, expect, it } from "vitest";
import type { Capabilities, NormalizedPR, RunInfo } from "../model";
import {
  buildTriage,
  defaultTriageUiState,
  fixtureNow,
  fixtureViewer,
} from "../triage";
import { makePR } from "../triage/fixtures";
import { menuItems, primaryAction, secondaryAction } from "./row-actions";

const caps = (cloudRuns: Capabilities["cloudRuns"]): Capabilities => ({
  cloudRuns,
  agentChat: "off",
});
const everyCapability = [caps("on"), caps("locked"), caps("absent")];
const mine = { login: fixtureViewer.login, isBot: false };

/** The row a PR gets on the real screen, so the group is never made up. */
function rowOf(pr: Partial<NormalizedPR>) {
  const row = buildTriage(
    [makePR({ number: 1, author: mine, ...pr })],
    fixtureViewer,
    defaultTriageUiState,
    fixtureNow,
  ).groups[0]?.rows[0];
  if (!row) throw new Error("no row");
  return row;
}

const run = (
  state: Exclude<RunInfo["state"], "queued" | "running">,
  where: RunInfo["where"] = "local",
): RunInfo => ({ id: "run", where, state });
const running = (where: RunInfo["where"]): RunInfo => ({
  id: "run",
  where,
  state: "running",
  startedAt: fixtureNow.toISOString(),
});

const failing = { requiredChecks: "failing" } as const;
const ready = { reviewDecision: "approved", mergeState: "clean" } as const;

describe("primary and secondary action", () => {
  it.each<
    [string, Partial<NormalizedPR>, ReturnType<typeof primaryAction>, unknown]
  >([
    ["checks failing", failing, "fix", "sendAgent"],
    ["merge conflict", { mergeState: "conflict" }, "fix", "sendAgent"],
    [
      "broken and behind",
      { ...failing, mergeState: "behind" },
      "fix",
      "sendAgent",
    ],
    [
      "broken with a queued run",
      {
        ...failing,
        latestRun: { id: "run", where: "local", state: "queued", position: 1 },
      },
      "viewRun",
      null,
    ],
    [
      "broken with a running run",
      { ...failing, latestRun: running("local") },
      "viewRun",
      null,
    ],
    ["blocked run", { latestRun: run("blocked") }, "viewRun", null],
    ["failed run", { latestRun: run("failed") }, "viewRun", "sendAgent"],
    [
      "still broken after a run",
      { ...failing, latestRun: run("succeeded") },
      "fix",
      "sendAgent",
    ],
    ["behind", { mergeState: "behind" }, "quickUpdate", null],
    [
      "approved but behind",
      { ...ready, mergeState: "behind" },
      "quickUpdate",
      null,
    ],
    ["own draft", { isDraft: true, ...failing }, "markReady", null],
    ["ready to merge", ready, "merge", null],
    [
      "approved while an agent is still pushing",
      { ...ready, latestRun: running("local") },
      "viewRun",
      null,
    ],
    ["waiting on reviewers", {}, "open", null],
    [
      "someone else's PR",
      { ...ready, author: { login: "jkim-dev", isBot: false } },
      "review",
      "approve",
    ],
  ])("%s", (_name, pr, primary, secondary) => {
    // Every value of the flag gives the same answer, so none can be a lock.
    for (const capabilities of everyCapability) {
      expect(primaryAction(rowOf(pr), capabilities)).toBe(primary);
      expect(secondaryAction(rowOf(pr), capabilities)).toBe(secondary);
    }
  });

  it("offers Fix, not a cloud run the user cannot open", () => {
    const row = rowOf({ ...failing, latestRun: running("cloud") });

    expect(primaryAction(row, caps("on"))).toBe("viewRun");
    expect(primaryAction(row, caps("locked"))).toBe("fix");
    expect(primaryAction(row, caps("absent"))).toBe("fix");
  });
});

describe("overflow items", () => {
  const wide = { isNarrow: false };

  it("takes Send agent in when the row has no space for it", () => {
    const row = rowOf(failing);

    expect(menuItems(row, caps("absent"), wide)).toEqual([]);
    expect(menuItems(row, caps("absent"), { isNarrow: true })).toEqual([
      "sendAgent",
    ]);
  });

  it("offers Merge only on the viewer's own ready PRs", () => {
    const others = { author: { login: "jkim-dev", isBot: false } };

    expect(menuItems(rowOf(ready), caps("on"), wide)).toEqual(["merge"]);
    expect(menuItems(rowOf({ ...ready, ...others }), caps("on"), wide)).toEqual(
      [],
    );
    expect(menuItems(rowOf({}), caps("on"), wide)).toEqual([]);
  });

  it("keeps the other steps of a broken row that has an old run", () => {
    const row = rowOf({
      ...failing,
      mergeState: "behind",
      latestRun: run("succeeded"),
    });

    expect(menuItems(row, caps("absent"), wide)).toEqual([
      "viewRun",
      "quickUpdate",
    ]);
  });

  it("shows the cloud fix only while cloud runs are locked", () => {
    const row = rowOf(failing);

    expect(menuItems(row, caps("locked"), wide)).toEqual(["fixInCloud"]);
    expect(menuItems(row, caps("on"), wide)).toEqual([]);
    expect(menuItems(row, caps("absent"), wide)).toEqual([]);
    expect(menuItems(rowOf(ready), caps("locked"), wide)).toEqual(["merge"]);
  });

  it("offers nothing more until an action is over, and again if it fails", () => {
    const items = (entry: Parameters<typeof menuItems>[2]["entry"]) =>
      menuItems(rowOf(ready), caps("on"), { isNarrow: false, entry });

    expect(items({ action: "merge", status: "pending" })).toEqual([]);
    expect(items({ action: "merge", status: "done" })).toEqual([]);
    expect(
      items({
        action: "merge",
        status: "failed",
        failure: { code: "headMoved" },
      }),
    ).toEqual(["merge"]);
  });
});
