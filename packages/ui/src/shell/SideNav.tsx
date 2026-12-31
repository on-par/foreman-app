import "./shell.css";
import {
  GearIcon,
  GitPullRequestIcon,
  type Icon,
  IssueOpenedIcon,
  PlayIcon,
  RepoIcon,
  SidebarCollapseIcon,
  SidebarExpandIcon,
} from "@primer/octicons-react";
import { CounterLabel } from "@primer/react";
import type { ReactNode } from "react";
import { strings } from "./strings";

const items = [
  ["pullRequests", GitPullRequestIcon],
  ["issues", IssueOpenedIcon],
  ["runs", PlayIcon],
  ["repos", RepoIcon],
  ["settings", GearIcon],
] as const satisfies readonly (readonly [string, Icon])[];

export type NavItem = (typeof items)[number][0];

export interface SideNavProps {
  /** The host stores the choice and binds the `[` shortcut. */
  collapsed?: boolean;
  onToggle: () => void;
  current: NavItem;
  /** An item without a handler is not shown. */
  onOpen: Partial<Record<NavItem, () => void>>;
  counts?: Partial<Record<NavItem, number>>;
  footer?: ReactNode;
}

/** A 56 px icon rail, or 240 px with labels and counts. */
export function SideNav({
  collapsed = true,
  onToggle,
  current,
  onOpen,
  counts = {},
  footer,
}: SideNavProps) {
  const toggleName = collapsed ? strings.expandNav : strings.collapseNav;
  const ToggleIcon = collapsed ? SidebarCollapseIcon : SidebarExpandIcon;

  return (
    <nav
      aria-label={strings.navLabel}
      className="fm-nav"
      data-collapsed={collapsed}
    >
      <button
        type="button"
        className="fm-nav-item fm-nav-toggle"
        aria-label={toggleName}
        aria-keyshortcuts="["
        onClick={onToggle}
      >
        <ToggleIcon />
        <span className="fm-nav-label">
          {collapsed ? toggleName : strings.collapse}
        </span>
      </button>
      <ul className="fm-nav-list">
        {items.map(([item, ItemIcon]) => {
          const open = onOpen[item];
          const count = counts[item];
          return (
            open && (
              <li key={item}>
                <button
                  type="button"
                  className="fm-nav-item"
                  aria-current={item === current ? "page" : undefined}
                  onClick={open}
                >
                  <ItemIcon />
                  <span className="fm-nav-label">{strings.nav[item]}</span>
                  {!collapsed && count !== undefined && (
                    <CounterLabel>{count}</CounterLabel>
                  )}
                </button>
              </li>
            )
          );
        })}
      </ul>
      {footer && <div className="fm-nav-footer">{footer}</div>}
    </nav>
  );
}
