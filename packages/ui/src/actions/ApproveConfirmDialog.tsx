import { ConfirmDialog, type ConfirmProps } from "./ConfirmDialog";
import { strings } from "./strings";

/** Posting a review always confirms (ADR 0016). */
export function ApproveConfirmDialog(props: ConfirmProps) {
  return (
    <ConfirmDialog
      {...props}
      action="approve"
      title={strings.approve.title}
      confirmLabel={strings.approve.confirm}
    >
      <div>{strings.approve.effect}</div>
    </ConfirmDialog>
  );
}
