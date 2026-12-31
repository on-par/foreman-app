import type { GroupName, TriageGroup as Group } from "@foreman-app/core";
import {
  AlertIcon,
  BellIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  DotFillIcon,
  type Icon,
} from "@primer/octicons-react";
import { Button, CounterLabel } from "@primer/react";
import { type ReactNode, useId } from "react";
import { strings } from "./strings";

export const groupIcons: Record<GroupName, Icon> = {
  broken: AlertIcon,
  attention: BellIcon,
  quiet: DotFillIcon,
};

export interface TriageGroupProps {
  group: Group;
  isCollapsed: boolean;
  onToggleCollapsed: () => void;
  onShowMore: () => void;
  /** One `PRRow` for each of the group's `visibleRows`. */
  children: ReactNode;
}

export function TriageGroup({
  group,
  isCollapsed,
  onToggleCollapsed,
  onShowMore,
  children,
}: TriageGroupProps) {
  const listId = useId();
  const GroupIcon = groupIcons[group.name];
  const Chevron = isCollapsed ? ChevronRightIcon : ChevronDownIcon;
  return (
    <section className="fm-card" aria-label={strings.groups[group.name]}>
      <h2 className="fm-group-heading">
        <button
          type="button"
          className="fm-group-toggle"
          aria-expanded={!isCollapsed}
          aria-controls={isCollapsed ? undefined : listId}
          onClick={onToggleCollapsed}
        >
          <GroupIcon className={`fm-group-icon-${group.name}`} />
          <span className="fm-caps">{strings.groups[group.name]}</span>
          <CounterLabel>{group.rows.length}</CounterLabel>
          <Chevron className="fm-push" />
        </button>
      </h2>
      {!isCollapsed && (
        <>
          <ul id={listId} className="fm-list">
            {children}
          </ul>
          {group.hiddenCount > 0 && (
            <div className="fm-show-more">
              <Button
                variant="invisible"
                size="small"
                leadingVisual={ChevronDownIcon}
                onClick={onShowMore}
              >
                {strings.showMore(group.hiddenCount)}
              </Button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
