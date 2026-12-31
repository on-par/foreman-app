import type { GroupName } from "./classify";
import { type TriageGroup, type TriageRow, toGroups } from "./groups";

/**
 * Applies a refresh without moving the row that has focus or an open menu. The
 * pinned row keeps its group and its place in it, but shows the fresh data.
 * Pass the PR id, never an index: the rows around the pinned one do change.
 */
export function holdOrder(
  prev: readonly TriageGroup[],
  next: readonly TriageGroup[],
  pinnedId: string | null,
): readonly TriageGroup[] {
  const isPinned = ({ pr }: TriageRow) => pr.id === pinnedId;
  const held = prev.find(({ rows }) => rows.some(isPinned));
  const pinned = next.flatMap(({ rows }) => rows).find(isPinned);
  if (!held || !pinned) return next;

  const nextGroup = (name: GroupName) =>
    next.find((group) => group.name === name);
  return toGroups(
    (name) => {
      const rows = (nextGroup(name)?.rows ?? []).filter(
        (row) => !isPinned(row),
      );
      return name === held.name
        ? rows.toSpliced(held.rows.findIndex(isPinned), 0, pinned)
        : rows;
    },
    (name) => (nextGroup(name) ?? held).isExpanded,
  );
}
