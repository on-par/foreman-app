import { type AgentStatus, agentStatus } from "./agent-status";
import type { NormalizedIssue } from "./model";

export interface IssueRow {
  issue: NormalizedIssue;
  status: AgentStatus;
}

/** The issues whose title, a label or an assignee contains the search text. */
export function issueRows(
  issues: readonly NormalizedIssue[],
  search: string,
): IssueRow[] {
  const text = search.trim().toLowerCase();
  return issues
    .filter(({ title, labels, assignees }) =>
      [title, ...labels, ...assignees.map(({ login }) => login)].some((field) =>
        field.toLowerCase().includes(text),
      ),
    )
    .map((issue) => ({ issue, status: agentStatus(issue.latestRun) }));
}
