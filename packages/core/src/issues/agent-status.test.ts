import { describe, expect, it } from "vitest";
import type { RunInfo } from "../model";
import { type AgentStatus, agentStatus } from "./agent-status";
import type { IssueRun } from "./model";

const toRun = (state: RunInfo["state"]): IssueRun => {
  const base = {
    id: "run-1",
    where: "local",
    pullRequestUrl: null,
  } as const;
  if (state === "queued") return { ...base, state, position: 1 };
  if (state === "running")
    return { ...base, state, startedAt: "2026-12-13T16:44:00Z" };
  return { ...base, state };
};

describe("agentStatus", () => {
  it("is none for an issue no agent has worked on", () => {
    expect(agentStatus(null)).toEqual({ kind: "none" });
  });

  it.each<[RunInfo["state"], AgentStatus["kind"]]>([
    ["queued", "active"],
    ["running", "active"],
    ["blocked", "active"],
    ["succeeded", "prOpened"],
    ["failed", "failed"],
    ["cancelled", "stopped"],
    ["interrupted", "stopped"],
  ])("maps a %s run to %s", (state, kind) => {
    expect(agentStatus(toRun(state)).kind).toBe(kind);
  });

  it("links the PR the run opened", () => {
    const url = "https://github.com/tallgrass/ledger-web/pull/244";

    expect(agentStatus({ ...toRun("succeeded"), pullRequestUrl: url })).toEqual(
      { kind: "prOpened", url },
    );
  });
});
