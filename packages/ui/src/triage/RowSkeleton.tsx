import { SkeletonBox } from "@primer/react";

/** A placeholder with a row's columns. Primer drops the shimmer itself. */
export function RowSkeleton() {
  return (
    <div className="fm-row fm-columns fm-skeleton" aria-hidden>
      <SkeletonBox className="fm-cell-select" width={16} height={16} />
      <SkeletonBox className="fm-cell-repo" width={140} height={12} />
      <SkeletonBox className="fm-cell-title" width="70%" height={14} />
      <SkeletonBox className="fm-cell-branch" width="50%" height={12} />
      <SkeletonBox className="fm-cell-role" width={58} height={20} />
      <SkeletonBox className="fm-cell-reviewers" width={80} height={20} />
      <div className="fm-cell-state">
        <SkeletonBox className="fm-cell-status" width={40} height={14} />
        <SkeletonBox className="fm-cell-updated" width={40} height={14} />
      </div>
      <SkeletonBox className="fm-cell-actions" width={88} height={32} />
    </div>
  );
}
