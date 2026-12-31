import type { TriageRow } from "@foreman-app/core";
import {
  GitMergeIcon,
  type Icon,
  type IconProps,
  LockIcon,
  PlayIcon,
  SparkleFillIcon,
  SyncIcon,
} from "@primer/octicons-react";
import { useEffect, useRef } from "react";
import type { RowMenuItem } from "../triage";
import type { MenuAction } from "./core";
import { strings } from "./strings";

/**
 * Marks its menu item as disabled for assistive technology, while a click still
 * opens the hint. `RowMenuItem` has no field for this, and `RowMenu` belongs to
 * the triage folder.
 */
function LockedItemIcon(props: IconProps) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    ref.current
      ?.closest('[role="menuitem"]')
      ?.setAttribute("aria-disabled", "true");
  }, []);
  return (
    <span ref={ref}>
      <LockIcon {...props} />
    </span>
  );
}

const icons: Record<MenuAction, Icon> = {
  sendAgent: SparkleFillIcon,
  viewRun: PlayIcon,
  quickUpdate: SyncIcon,
  merge: GitMergeIcon,
  fixInCloud: LockedItemIcon,
};

/**
 * An item without a handler is left out. `merge`, `sendAgent` and `fixInCloud`
 * open the merge dialog, the job picker and the locked hint.
 */
export type MenuActionHandlers = Partial<
  Record<MenuAction, (row: TriageRow) => void>
>;

/** Adds the row's own items to the base ones, above Hide this repo. */
export function actionMenuItems(
  base: readonly RowMenuItem[],
  actions: readonly MenuAction[],
  row: TriageRow,
  handlers: MenuActionHandlers,
): RowMenuItem[] {
  const items = actions.flatMap((action): RowMenuItem[] => {
    const handler = handlers[action];
    if (!handler) return [];
    return [
      {
        id: action,
        label: strings.menu[action],
        icon: icons[action],
        dividerBefore: action === "merge" || action === "fixInCloud",
        onSelect: () => handler(row),
      },
    ];
  });
  const end = base.findIndex(({ id }) => id === "hideRepo");
  return base.toSpliced(end === -1 ? base.length : end, 0, ...items);
}
