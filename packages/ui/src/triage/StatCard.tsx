import type { StatName } from "@foreman-app/core";
import { CircleIcon, DotFillIcon } from "@primer/octicons-react";
import { SkeletonBox } from "@primer/react";
import { strings } from "./strings";

export interface StatCardProps {
  id: StatName;
  /** Null while the count is not known. */
  value: number | null;
  isSelected: boolean;
  /** Called on every click. Clicking the selected card asks to clear it. */
  onClick: (id: StatName) => void;
}

export function StatCard({ id, value, isSelected, onClick }: StatCardProps) {
  return (
    <button
      type="button"
      className="fm-stat"
      aria-pressed={isSelected}
      disabled={value === null}
      onClick={() => onClick(id)}
    >
      <span className="fm-stat-label fm-caps">
        {id === "draft" ? (
          <CircleIcon size={8} className="fm-stat-dot-draft" />
        ) : (
          <DotFillIcon className={`fm-stat-dot-${id}`} />
        )}
        {strings.summary.stats[id]}
      </span>
      {value === null ? (
        <SkeletonBox width={36} height={24} />
      ) : (
        <span className="fm-stat-value">{value}</span>
      )}
    </button>
  );
}
