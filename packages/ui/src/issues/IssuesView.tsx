import { SearchIcon, SyncIcon, XCircleFillIcon } from "@primer/octicons-react";
import {
  ActionList,
  ActionMenu,
  Button,
  Spinner,
  TextInput,
} from "@primer/react";
import type { ReactNode } from "react";
import { EmptyState } from "../triage/EmptyState";
import type { IssueRow } from "@foreman-app/core";
import { IssuesTable, type IssuesTableProps } from "./IssuesTable";
import { strings } from "./strings";

export type IssuesData =
  | { state: "loading" }
  | {
      state: "ready";
      /** The rows that match the search. */
      rows: readonly IssueRow[];
      /** Every open issue in the repo, whatever the search. */
      openCount: number;
    };

export interface IssuesViewProps extends Omit<IssuesTableProps, "rows"> {
  data: IssuesData;
  /** What went wrong last. An older list stays under it. */
  problem?: keyof typeof strings.problems | null;
  /** As `owner/name`. */
  repo: string;
  repos: readonly string[];
  onRepoChange: (repo: string) => void;
  search: string;
  onSearchChange: (search: string) => void;
  onRefresh: () => void;
  /** Goes first, for the host's view switch. */
  leading?: ReactNode;
}

export function IssuesView({
  data,
  problem,
  repo,
  repos,
  onRepoChange,
  search,
  onSearchChange,
  onRefresh,
  leading,
  ...table
}: IssuesViewProps) {
  const isLoading = data.state === "loading" && problem !== "load";
  return (
    <section
      className="fm-issues"
      aria-label={strings.issues}
      aria-busy={isLoading}
    >
      <div className="fm-filter-row">
        {leading}
        <TextInput
          className="fm-search fm-push"
          type="search"
          leadingVisual={SearchIcon}
          aria-label={strings.search}
          placeholder={strings.search}
          value={search}
          onChange={({ target }) => onSearchChange(target.value)}
        />
        <Button leadingVisual={SyncIcon} onClick={onRefresh}>
          {strings.refresh}
        </Button>
      </div>

      <div className="fm-card fm-issues-card">
        <div className="fm-issues-heading">
          <h2 className="fm-caps">{strings.heading}</h2>
          <ActionMenu>
            <ActionMenu.Button aria-label={strings.repo(repo)}>
              {repo}
            </ActionMenu.Button>
            <ActionMenu.Overlay>
              <ActionList selectionVariant="single">
                {repos.map((name) => (
                  <ActionList.Item
                    key={name}
                    selected={name === repo}
                    onSelect={() => onRepoChange(name)}
                  >
                    {name}
                  </ActionList.Item>
                ))}
              </ActionList>
            </ActionMenu.Overlay>
          </ActionMenu>
          {isLoading && <p className="fm-muted fm-small">{strings.loading}</p>}
          {data.state === "ready" && (
            <p className="fm-muted fm-small">
              {strings.count(data.openCount, repo)}
            </p>
          )}
          {problem && (
            <p role="alert" className="fm-action-error">
              <XCircleFillIcon /> {strings.problems[problem]}
            </p>
          )}
        </div>
        {isLoading && (
          <div className="fm-issues-loading">
            <Spinner srText={null} />
          </div>
        )}
        {data.state === "ready" && data.rows.length > 0 && (
          <IssuesTable {...table} rows={data.rows} />
        )}
      </div>

      {data.state === "ready" &&
        data.rows.length === 0 &&
        (data.openCount === 0 ? (
          <EmptyState
            kind="done"
            title={strings.empty}
            body={strings.emptyBody(repo)}
          />
        ) : (
          <EmptyState
            kind="noMatches"
            title={strings.noMatches}
            action={
              <Button onClick={() => onSearchChange("")}>
                {strings.clearFilter}
              </Button>
            }
          />
        ))}
    </section>
  );
}
