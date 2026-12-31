import { Chip } from "../triage/Chip";
import { AgentStatusCell } from "./AgentStatusCell";
import type { IssueRow, NormalizedIssue } from "@foreman-app/core";
import { strings } from "./strings";

export interface IssuesTableProps {
  rows: readonly IssueRow[];
  now: Date;
  onOpen: (issue: NormalizedIssue) => void;
}

export function IssuesTable({ rows, now, onOpen }: IssuesTableProps) {
  const { columns } = strings;
  return (
    <table className="fm-issues-table">
      <thead>
        <tr>
          <th scope="col">{columns.issue}</th>
          <th scope="col">{columns.assignees}</th>
          <th scope="col">{columns.status}</th>
          <th scope="col">{columns.updated}</th>
        </tr>
      </thead>
      <tbody>
        {rows.map(({ issue, status }) => (
          <tr key={issue.id}>
            <td>
              {/* CSS stretches the button over the row, so a click anywhere opens it. */}
              <button
                type="button"
                className="fm-issue-title"
                onClick={() => onOpen(issue)}
              >
                {issue.title}{" "}
                <span className="fm-issue-number">#{issue.number}</span>
              </button>
              <div className="fm-issue-meta">
                {issue.labels.map((label) => (
                  <Chip key={label} tone="info">
                    {label}
                  </Chip>
                ))}
                {strings.by(issue.author.login)}
              </div>
            </td>
            <td className="fm-muted fm-small">
              {issue.assignees.map(({ login }) => login).join(", ") ||
                strings.none}
            </td>
            <td>
              <AgentStatusCell status={status} now={now} none={strings.none} />
            </td>
            <td className="fm-muted fm-small">
              {strings.ago(now.getTime() - Date.parse(issue.updatedAt))}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
