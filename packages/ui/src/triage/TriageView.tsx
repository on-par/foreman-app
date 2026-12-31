import type {
  GroupName,
  StatName,
  TriageRow,
  TriageUiState,
  TriageViewModel,
} from "@foreman-app/core";
import { PlusIcon } from "@primer/octicons-react";
import { Button, Checkbox } from "@primer/react";
import { type ReactNode, useRef } from "react";
import { EmptyState } from "./EmptyState";
import { FilterBar, type Filters, type OptionalFilters } from "./FilterBar";
import { PRRow, type RoleNote } from "./PRRow";
import type { RowMenuItem } from "./RowMenu";
import { RowSkeleton } from "./RowSkeleton";
import { StatusBanner } from "./StatusBanner";
import { SummaryCard } from "./SummaryCard";
import { strings } from "./strings";
import { TriageGroup } from "./TriageGroup";

/** What the host has to show. Times are ISO 8601. */
export type TriageData =
  | { state: "loading" }
  | { state: "ready"; view: TriageViewModel; updatedAt: string }
  | {
      /** `view` is the last list that loaded, at `updatedAt`. */
      state: "rateLimited";
      view: TriageViewModel;
      updatedAt: string;
      retryAt: string;
    }
  | { state: "disconnected"; onReconnect: () => void }
  /** The first load failed, so there is no list to show. */
  | { state: "failed"; onRetry: () => void };

export interface TriageViewProps extends OptionalFilters {
  data: TriageData;
  /** Drives every relative time and the retry countdown. */
  now: Date;
  org: string;
  /** The host's product name. */
  product: string;
  filters: Filters & Pick<TriageUiState, "stat">;
  onFiltersChange: (change: Partial<Filters>) => void;
  /** Called on every click. The host clears the filter it already has. */
  onStatClick: (stat: StatName) => void;
  onClearFilters: () => void;
  onRefresh: () => void;
  /** A newer list is on its way. The one on screen stays. */
  isRefreshing?: boolean;
  collapsedGroups: readonly GroupName[];
  onToggleGroup: (name: GroupName) => void;
  onShowMore: (name: GroupName) => void;
  /** PR ids. */
  selectedIds: readonly string[];
  onSelectionChange: (ids: string[]) => void;
  onToggleFavorite: (row: TriageRow) => void;
  menuItems: (row: TriageRow) => readonly RowMenuItem[];
  /** Replaces a row's default primary action, a link to GitHub. */
  renderActions?: (row: TriageRow) => ReactNode;
  roleNotes?: (row: TriageRow) => readonly RoleNote[];
  onNewIssue?: () => void;
  /** Goes first in the filter bar, for the host's view switch. */
  leading?: ReactNode;
  /** Goes between the summary and the list. */
  notice?: ReactNode;
}

export function TriageView(props: TriageViewProps) {
  const { data, now, filters, onStatClick } = props;
  const view = "view" in data ? data.view : null;
  const problem = problemOf(data, props.product);
  return (
    <section
      className="fm-triage"
      aria-label={strings.triage}
      aria-busy={data.state === "loading" || props.isRefreshing === true}
    >
      <div className="fm-triage-body">
        {data.state === "rateLimited" && (
          <StatusBanner
            tone="attention"
            title={strings.states.rateLimited}
            body={strings.states.rateLimitedBody(
              now.getTime() - Date.parse(data.updatedAt),
              Date.parse(data.retryAt) - now.getTime(),
            )}
          />
        )}
        {problem ? (
          <StatusBanner
            tone="danger"
            title={problem.title}
            body={problem.body}
            action={
              <Button className="fm-accent-button" onClick={problem.onFix}>
                {problem.fix}
              </Button>
            }
          />
        ) : (
          <FilterBar
            {...props}
            isRefreshDisabled={
              data.state === "rateLimited" &&
              Date.parse(data.retryAt) > now.getTime()
            }
            tabCounts={view && view.tabCounts}
            needsUpdatingCount={view?.needsUpdatingCount ?? 0}
          />
        )}
        <div className={problem ? "fm-faded" : undefined}>
          <SummaryCard
            stats={view && view.stats}
            selected={filters.stat}
            onStatClick={onStatClick}
            note={summaryNote(props)}
          />
        </div>
        {props.notice}
        {view ? (
          <Groups {...props} view={view} />
        ) : (
          <Placeholder isFaded={problem !== null} note={problem?.note} />
        )}
      </div>
    </section>
  );
}

/** Why there is no list, and the one way to get it back. */
function problemOf(data: TriageData, product: string) {
  const { states } = strings;
  switch (data.state) {
    case "disconnected":
      return {
        title: states.disconnected,
        body: states.disconnectedBody(product),
        fix: states.reconnect,
        onFix: data.onReconnect,
        note: states.returns,
      };
    case "failed":
      return {
        title: states.failed,
        body: states.failedBody,
        fix: states.tryAgain,
        onFix: data.onRetry,
      };
    default:
      return null;
  }
}

function summaryNote({
  data,
  now,
  org,
  isRefreshing,
}: TriageViewProps): string | undefined {
  if (data.state === "loading") return strings.summary.loading;
  if (!("view" in data)) return undefined;
  const updated = strings.summary.updated(data.updatedAt, now, org);
  return isRefreshing ? strings.summary.refreshing(updated) : updated;
}

function Placeholder({ isFaded, note }: { isFaded: boolean; note?: string }) {
  const groups: GroupName[] = ["broken", "attention"];
  return (
    <>
      {groups.map((name) => (
        <div
          key={name}
          className={isFaded ? "fm-card fm-faded" : "fm-card"}
          aria-hidden
        >
          <div className="fm-group-heading fm-group-toggle fm-caps">
            {strings.groups[name]}
          </div>
          <RowSkeleton />
          <RowSkeleton />
        </div>
      ))}
      {note && <p className="fm-returns fm-muted">{note}</p>}
    </>
  );
}

function Groups({
  view,
  now,
  org,
  collapsedGroups,
  onToggleGroup,
  onShowMore,
  selectedIds,
  onSelectionChange,
  onToggleFavorite,
  onClearFilters,
  onNewIssue,
  menuItems,
  renderActions,
  roleNotes,
}: TriageViewProps & { view: TriageViewModel }) {
  /** Where a Shift click starts its range. */
  const anchorId = useRef<string>(undefined);

  if (view.stats.all === 0)
    return (
      <EmptyState
        kind="done"
        title={strings.states.empty}
        body={
          view.mutedCount > 0
            ? strings.states.emptyMuted(view.mutedCount)
            : strings.states.emptyBody(org)
        }
        action={
          onNewIssue && (
            <Button leadingVisual={PlusIcon} onClick={onNewIssue}>
              {strings.states.newIssue}
            </Button>
          )
        }
      />
    );
  if (view.groups.length === 0)
    return (
      <EmptyState
        kind="noMatches"
        title={strings.states.noMatches}
        action={
          <Button onClick={onClearFilters}>
            {strings.states.clearFilters}
          </Button>
        }
      />
    );

  const shownIds = view.groups
    .filter(({ name }) => !collapsedGroups.includes(name))
    .flatMap(({ visibleRows }) => visibleRows.map(({ pr }) => pr.id));
  const shownSelected = shownIds.filter((id) => selectedIds.includes(id));
  const allSelected =
    shownIds.length > 0 && shownSelected.length === shownIds.length;

  const setSelected = (ids: readonly string[], checked: boolean) => {
    const others = selectedIds.filter((id) => !ids.includes(id));
    onSelectionChange(checked ? [...others, ...ids] : others);
  };
  const selectRow = (id: string, checked: boolean, extend: boolean) => {
    const to = shownIds.indexOf(id);
    const anchor = anchorId.current ? shownIds.indexOf(anchorId.current) : -1;
    const from = extend && anchor !== -1 ? anchor : to;
    anchorId.current = id;
    setSelected(
      shownIds.slice(Math.min(from, to), Math.max(from, to) + 1),
      checked,
    );
  };

  return (
    <>
      <div className="fm-columns fm-column-headings">
        <div className="fm-cell-select">
          <Checkbox
            aria-label={strings.selectAll}
            checked={allSelected}
            indeterminate={!allSelected && shownSelected.length > 0}
            onChange={() => setSelected(shownIds, !allSelected)}
          />
        </div>
        <span className="fm-cell-repo">{strings.columns.pullRequest}</span>
        <span className="fm-cell-role">{strings.columns.role}</span>
        <span className="fm-cell-reviewers">{strings.columns.reviewers}</span>
        <div className="fm-cell-state">
          <span className="fm-cell-status">{strings.columns.status}</span>
          <span className="fm-cell-updated">{strings.columns.updated}</span>
        </div>
        <span className="fm-cell-actions">{strings.columns.actions}</span>
      </div>
      {view.groups.map((group) => (
        <TriageGroup
          key={group.name}
          group={group}
          isCollapsed={collapsedGroups.includes(group.name)}
          onToggleCollapsed={() => onToggleGroup(group.name)}
          onShowMore={() => onShowMore(group.name)}
        >
          {group.visibleRows.map((row) => (
            <PRRow
              key={row.pr.id}
              row={row}
              now={now}
              isSelected={selectedIds.includes(row.pr.id)}
              onSelect={(checked, extend) =>
                selectRow(row.pr.id, checked, extend)
              }
              onToggleFavorite={() => onToggleFavorite(row)}
              menuItems={menuItems(row)}
              actions={renderActions?.(row)}
              roleNotes={roleNotes?.(row)}
            />
          ))}
        </TriageGroup>
      ))}
    </>
  );
}
