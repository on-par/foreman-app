import type { NormalizedPR } from "@foreman-app/core";
import { type Icon, XCircleFillIcon } from "@primer/octicons-react";
import { Dialog } from "@primer/react";
import {
  type ReactNode,
  type RefObject,
  useEffect,
  useRef,
  useState,
} from "react";
import type { ActionEntry, TrackedAction } from "./core";
import { strings } from "./strings";

export interface ConfirmProps {
  /** Pass the newest data while the dialog is open. */
  pr: NormalizedPR;
  /** The PR's entry in the action state. */
  entry?: ActionEntry;
  /** Gets the head commit the user saw, even when the PR has moved on. */
  onConfirm: (expectedHeadSha: string) => void;
  /** Called for Cancel, Esc and the close button. */
  onCancel: () => void;
  /** Reload the PR and dismiss the failure. */
  onRefresh: () => void;
}

/**
 * Remembers what had focus before the dialog. Its effect runs after a closing
 * overflow menu gives focus back to its button, and before the dialog takes it.
 */
function FocusOrigin({ target }: { target: RefObject<HTMLElement | null> }) {
  useEffect(() => {
    if (document.activeElement instanceof HTMLElement)
      target.current ??= document.activeElement;
  }, [target]);
  return null;
}

/** The card for an action that always confirms. Focus starts on Cancel. */
export function ConfirmDialog({
  action,
  title,
  confirmLabel,
  confirmIcon,
  isReady = true,
  children,
  pr,
  entry,
  onConfirm,
  onCancel,
  onRefresh,
}: ConfirmProps & {
  action: TrackedAction;
  title: ReactNode;
  confirmLabel: string;
  confirmIcon?: Icon;
  isReady?: boolean;
  children: ReactNode;
}) {
  const originRef = useRef<HTMLElement>(null);
  const [seenSha, setSeenSha] = useState(pr.headSha);
  const [acceptsNextSha, setAcceptsNextSha] = useState(false);
  // The user asked to see the new commit, so the next one counts as seen.
  if (acceptsNextSha && pr.headSha !== seenSha) {
    setSeenSha(pr.headSha);
    setAcceptsNextSha(false);
  }

  const current = entry?.action === action ? entry : undefined;
  const isPending = current?.status === "pending";
  const failure =
    pr.headSha !== seenSha
      ? ({ code: "headMoved" } as const)
      : current?.status === "failed"
        ? current.failure
        : null;
  const hasMoved = failure?.code === "headMoved";

  const confirm = () => {
    if (!hasMoved) {
      onConfirm(seenSha);
      return;
    }
    setAcceptsNextSha(true);
    onRefresh();
  };

  return (
    <Dialog
      title={title}
      width="large"
      onClose={onCancel}
      returnFocusRef={originRef}
      footerButtons={[
        {
          content: strings.dialog.cancel,
          onClick: onCancel,
          disabled: isPending,
          autoFocus: true,
        },
        {
          content: hasMoved
            ? strings.dialog.refresh
            : failure
              ? strings.dialog.tryAgain
              : confirmLabel,
          leadingVisual: failure ? undefined : confirmIcon,
          buttonType: hasMoved ? "default" : "primary",
          disabled: !hasMoved && !isReady,
          loading: isPending,
          onClick: confirm,
        },
      ]}
    >
      <FocusOrigin target={originRef} />
      <div className="fm-confirm">
        <div>
          <strong>{pr.title}</strong>{" "}
          <span className="fm-confirm-muted">#{pr.number}</span>
          <div className="fm-confirm-muted fm-confirm-small">
            {pr.repo.name} · {pr.headBranch} → {pr.baseBranch}
          </div>
          <div className="fm-confirm-muted fm-confirm-small">
            {strings.dialog.commit(seenSha.slice(0, 7))}
          </div>
        </div>
        {children}
        {failure && (
          <p role="alert" className="fm-action-error">
            <XCircleFillIcon /> {strings.failure(action, failure)}
          </p>
        )}
      </div>
    </Dialog>
  );
}
