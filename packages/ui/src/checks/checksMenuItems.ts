import type { TriageRow } from "@foreman-app/core";
import { ChecklistIcon, SyncIcon } from "@primer/octicons-react";
import type { RowMenuItem } from "../triage";
import { strings } from "./strings";

/**
 * Adds the item that opens the checks panel to a row with failing checks, above
 * the first divider. Without `canRerun` it only offers to view them.
 */
export function checksMenuItems(
  base: readonly RowMenuItem[],
  { pr }: TriageRow,
  { canRerun, onOpen }: { canRerun: boolean; onOpen: () => void },
): RowMenuItem[] {
  if (pr.requiredChecks !== "failing" && pr.optionalChecks !== "failing")
    return [...base];
  const end = base.findIndex(({ dividerBefore }) => dividerBefore);
  return base.toSpliced(end === -1 ? base.length : end, 0, {
    id: "checks",
    label: canRerun ? strings.rerun : strings.viewFailed,
    icon: canRerun ? SyncIcon : ChecklistIcon,
    onSelect: onOpen,
  });
}
