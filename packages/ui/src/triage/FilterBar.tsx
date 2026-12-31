import type { SortName, TabName, TriageUiState } from "@foreman-app/core";
import {
  AlertIcon,
  SearchIcon,
  StarIcon,
  SyncIcon,
  TriangleDownIcon,
} from "@primer/octicons-react";
import {
  ActionList,
  ActionMenu,
  Button,
  Checkbox,
  CounterLabel,
  TextInput,
  ToggleSwitch,
} from "@primer/react";
import { type ReactNode, useId } from "react";
import { strings } from "./strings";

const text = strings.filters;
const tabNames = Object.keys(text.tabs) as TabName[];
const sortNames = Object.keys(text.sorts) as SortName[];

export type Filters = Pick<
  TriageUiState,
  "tab" | "sort" | "hideDrafts" | "search"
>;

export interface Toggle {
  checked: boolean;
  onChange: (checked: boolean) => void;
}

/** Controls that show only when the host passes them. */
export interface OptionalFilters {
  draftReviews?: Toggle;
  autoUpdate?: Toggle;
  onAccessClick?: () => void;
  onNeedsUpdatingClick?: () => void;
}

export interface FilterBarProps extends OptionalFilters {
  filters: Filters;
  onFiltersChange: (change: Partial<Filters>) => void;
  onRefresh: () => void;
  isRefreshDisabled?: boolean;
  /** Null while the counts are not known. */
  tabCounts: Record<TabName, number> | null;
  needsUpdatingCount: number;
  /** Goes first, for the host's view switch. */
  leading?: ReactNode;
}

export function FilterBar({
  filters,
  onFiltersChange,
  onRefresh,
  isRefreshDisabled,
  tabCounts,
  needsUpdatingCount,
  leading,
  draftReviews,
  autoUpdate,
  onAccessClick,
  onNeedsUpdatingClick,
}: FilterBarProps) {
  return (
    <div className="fm-filters">
      <div className="fm-filter-row">
        {leading}
        {draftReviews && (
          <LabelledToggle label={text.draftReviews} {...draftReviews} />
        )}
        <TextInput
          className="fm-search fm-push"
          type="search"
          leadingVisual={SearchIcon}
          aria-label={text.search}
          placeholder={text.search}
          value={filters.search}
          onChange={({ target }) => onFiltersChange({ search: target.value })}
        />
        <Button
          leadingVisual={SyncIcon}
          onClick={onRefresh}
          disabled={isRefreshDisabled}
        >
          {text.refresh}
        </Button>
      </div>

      <div className="fm-filter-row fm-filter-row-tabs">
        <div className="fm-tabs" role="group" aria-label={text.view}>
          {tabNames.map((tab) => (
            <button
              key={tab}
              type="button"
              className="fm-tab"
              aria-pressed={tab === filters.tab}
              onClick={() => onFiltersChange({ tab })}
            >
              {tab === "favorites" && <StarIcon />}
              {text.tabs[tab]}
              {tabCounts && <CounterLabel>{tabCounts[tab]}</CounterLabel>}
            </button>
          ))}
        </div>
        <div className="fm-filter-controls">
          {onAccessClick && (
            <Button trailingVisual={TriangleDownIcon} onClick={onAccessClick}>
              {text.anyAccess}
            </Button>
          )}
          <label className="fm-inline">
            <Checkbox
              checked={filters.hideDrafts}
              onChange={({ target }) =>
                onFiltersChange({ hideDrafts: target.checked })
              }
            />
            {text.hideDrafts}
          </label>
          <ActionMenu>
            <ActionMenu.Button>{text.sort(filters.sort)}</ActionMenu.Button>
            <ActionMenu.Overlay>
              <ActionList selectionVariant="single">
                {sortNames.map((sort) => (
                  <ActionList.Item
                    key={sort}
                    selected={sort === filters.sort}
                    onSelect={() => onFiltersChange({ sort })}
                  >
                    {text.sort(sort)}
                  </ActionList.Item>
                ))}
              </ActionList>
            </ActionMenu.Overlay>
          </ActionMenu>
          {onNeedsUpdatingClick && needsUpdatingCount > 0 && (
            <button
              type="button"
              className="fm-needs-updating"
              onClick={onNeedsUpdatingClick}
            >
              <AlertIcon size={12} /> {text.needsUpdating(needsUpdatingCount)}
            </button>
          )}
          {autoUpdate && (
            <LabelledToggle label={text.autoUpdate} {...autoUpdate} />
          )}
        </div>
      </div>
    </div>
  );
}

function LabelledToggle({
  label,
  checked,
  onChange,
}: Toggle & { label: string }) {
  const id = useId();
  return (
    <span className="fm-inline">
      <ToggleSwitch
        size="small"
        aria-labelledby={id}
        checked={checked}
        onChange={onChange}
      />
      <span id={id}>{label}</span>
    </span>
  );
}
