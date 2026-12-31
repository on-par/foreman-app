import type { IssueRun } from "./model";

export type AgentStatus =
  | { kind: "none" | "failed" }
  /** The run is not over, so the issue cannot take another one. */
  | { kind: "active"; run: IssueRun }
  /** The run ended early without failing. */
  | { kind: "stopped"; run: IssueRun }
  | { kind: "prOpened"; url: string | null };

export function agentStatus(run: IssueRun | null): AgentStatus {
  switch (run?.state) {
    case undefined:
      return { kind: "none" };
    case "queued":
    case "running":
    case "blocked":
      return { kind: "active", run };
    case "cancelled":
    case "interrupted":
      return { kind: "stopped", run };
    case "failed":
      return { kind: "failed" };
    case "succeeded":
      // A run succeeds only once its PR is open (ADR 0010).
      return { kind: "prOpened", url: run.pullRequestUrl };
  }
}
