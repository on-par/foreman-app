import { CheckIcon, GitMergeIcon, XIcon } from "@primer/octicons-react";
import { ConfirmDialog, type ConfirmProps } from "./ConfirmDialog";
import type { MergeReadiness } from "@foreman-app/core";
import { strings } from "./strings";

export interface MergeConfirmDialogProps
  extends Omit<ConfirmProps, "onConfirm"> {
  /** From core's `mergeReadiness(pr)`. */
  readiness: MergeReadiness;
  onMerge: (expectedHeadSha: string) => void;
}

/** Nothing merges until the user confirms here. Squash only (ADR 0007). */
export function MergeConfirmDialog({
  readiness: { review, checks, conflicts },
  onMerge,
  ...props
}: MergeConfirmDialogProps) {
  const lines = [
    { ok: review.ok, text: strings.merge.review(review) },
    { ok: checks.ok, text: strings.merge.checks(checks) },
    {
      ok: conflicts.ok,
      text: strings.merge.conflicts(conflicts, props.pr.baseBranch),
    },
  ];
  return (
    <ConfirmDialog
      {...props}
      action="merge"
      title={
        <span className="fm-confirm-title">
          <GitMergeIcon /> {strings.merge.title}
        </span>
      }
      confirmLabel={strings.merge.confirm}
      confirmIcon={GitMergeIcon}
      isReady={lines.every(({ ok }) => ok)}
      onConfirm={onMerge}
    >
      <ul className="fm-readiness">
        {lines.map(({ ok, text }) => (
          <li key={text} className={ok ? undefined : "fm-readiness-failed"}>
            {ok ? <CheckIcon /> : <XIcon />} {text}
          </li>
        ))}
      </ul>
      <div>{strings.merge.method}</div>
    </ConfirmDialog>
  );
}
