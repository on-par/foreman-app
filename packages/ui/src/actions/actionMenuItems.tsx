import type { MenuAction, PrimaryAction, TriageRow } from "@foreman-app/core";
import {
  GitMergeIcon,
  type Icon,
  LockIcon,
  PlayIcon,
  SparkleFillIcon,
  SyncIcon,
} from "@primer/octicons-react";
import type { RowMenuItem } from "../triage";
import { strings } from "./strings";

const icons: Record<MenuAction, Icon> = {
  sendAgent: SparkleFillIcon,
  viewRun: PlayIcon,
  quickUpdate: SyncIcon,
  merge: GitMergeIcon,
  fixInCloud: LockIcon,
};

/**
 * An item without a handler is left out. `merge`, `sendAgent` and `fixInCloud`
 * open the merge dialog, the job picker and the locked hint.
 */
export type MenuActionHandlers = Partial<
  Record<MenuAction, (row: TriageRow) => void>
>;

/**
 * Adds the row's own items to the base ones, above Hide this repo. The one that
 * is also the row's `primary` action shows that Enter runs it.
 */
export function actionMenuItems(
  base: readonly RowMenuItem[],
  actions: readonly MenuAction[],
  row: TriageRow,
  primary: PrimaryAction,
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
        isLocked: action === "fixInCloud",
        shortcut: action === primary ? "primary" : undefined,
        onSelect: () => handler(row),
      },
    ];
  });
  const end = base.findIndex(({ id }) => id === "hideRepo");
  return base.toSpliced(end === -1 ? base.length : end, 0, ...items);
}
