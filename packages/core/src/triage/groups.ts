import type { NormalizedPR } from "../model";
import type { Classification, GroupName } from "./classify";

const ROWS_SHOWN = 5;
const GROUP_ORDER: readonly GroupName[] = ["broken", "attention", "quiet"];

export type TriageRow = Classification & {
  pr: NormalizedPR;
  role: "author" | "reviewer" | "none";
  isFavorite: boolean;
};

export interface TriageGroup {
  name: GroupName;
  rows: readonly TriageRow[];
  /** The rows to draw: the first 5, or all of them once expanded. */
  visibleRows: readonly TriageRow[];
  /** The N in "Show N more". */
  hiddenCount: number;
  isExpanded: boolean;
}

/** Builds the groups in display order and leaves out empty ones. */
export function toGroups(
  rowsOf: (name: GroupName) => readonly TriageRow[],
  isExpanded: (name: GroupName) => boolean,
): TriageGroup[] {
  return GROUP_ORDER.map((name) => {
    const rows = rowsOf(name);
    const expanded = isExpanded(name);
    const visibleRows = expanded ? rows : rows.slice(0, ROWS_SHOWN);
    return {
      name,
      rows,
      visibleRows,
      hiddenCount: rows.length - visibleRows.length,
      isExpanded: expanded,
    };
  }).filter(({ rows }) => rows.length > 0);
}
