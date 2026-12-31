import type {
  ActionEntry,
  JobType,
  PrimaryAction,
  SecondaryAction,
  TriageRow,
} from "@foreman-app/core";
import {
  CheckIcon,
  GitMergeIcon,
  type Icon,
  SparkleFillIcon,
  XCircleFillIcon,
  XIcon,
} from "@primer/octicons-react";
import { Button, IconButton, LinkButton } from "@primer/react";
import { useRef } from "react";
import { JobPicker } from "./JobPicker";
import { LockedHint } from "./LockedHint";
import { strings } from "./strings";

/**
 * A button without a handler is left out. `merge` and `approve` open their
 * confirm dialog; the others act at once.
 */
export type RowActionHandlers = Partial<
  Record<
    Exclude<PrimaryAction, "open"> | "approve" | "security",
    (row: TriageRow) => void
  >
> & { sendAgent?: (row: TriageRow, job: JobType) => void };

export type RowOverlay = "jobs" | "lockedHint";

export interface RowActionsProps {
  row: TriageRow;
  /** From core's `primaryAction` and `secondaryAction`. */
  primary: PrimaryAction;
  secondary: SecondaryAction | null;
  /** The row's entry in the action state. */
  entry?: ActionEntry;
  handlers: RowActionHandlers;
  /**
   * Then Send agent is in the overflow menu, Security is left out, and Approve
   * has no icon, so that it fits beside Review.
   */
  isNarrow: boolean;
  /** What is open over this row. The overflow menu opens these too. */
  overlay: RowOverlay | null;
  onOverlayChange: (overlay: RowOverlay | null) => void;
  onDismissFailure: () => void;
  /** The host's product name. */
  product: string;
  onConnect?: () => void;
}

const looks: Partial<
  Record<
    PrimaryAction,
    { icon?: Icon; variant?: "primary"; className?: string }
  >
> = {
  fix: { icon: SparkleFillIcon, className: "fm-brand-button" },
  markReady: { variant: "primary" },
  merge: { icon: GitMergeIcon, variant: "primary" },
};

/** The `actions` slot of a `PRRow`. */
export function RowActions({
  row,
  primary,
  secondary,
  entry,
  handlers,
  isNarrow,
  overlay,
  onOverlayChange,
  onDismissFailure,
  product,
  onConnect,
}: RowActionsProps) {
  const primaryRef = useRef<HTMLElement>(null);
  const sendAgentRef = useRef<HTMLButtonElement>(null);
  const setPrimaryRef = (element: HTMLElement | null) => {
    primaryRef.current = element;
  };

  if (entry?.status === "done")
    return (
      <span className="fm-action-done">
        <CheckIcon /> {strings.done[entry.action]}
      </span>
    );

  const isPending = entry?.status === "pending";
  const onPrimary = primary === "open" ? undefined : handlers[primary];
  const { sendAgent, approve, security } = handlers;
  const showsSendAgent =
    secondary === "sendAgent" && sendAgent !== undefined && !isNarrow;
  const look = looks[primary];

  return (
    <div className="fm-row-actions">
      <div className="fm-row-buttons">
        {primary !== "open" && onPrimary ? (
          <Button
            ref={setPrimaryRef}
            variant={look?.variant}
            className={look?.className}
            leadingVisual={look?.icon}
            loading={isPending}
            onClick={() => onPrimary(row)}
          >
            {strings.actions[primary]}
          </Button>
        ) : (
          <LinkButton
            ref={setPrimaryRef}
            href={row.pr.url}
            target="_blank"
            rel="noreferrer"
          >
            {strings.openOnGitHub}
          </LinkButton>
        )}
        {showsSendAgent && (
          <Button
            ref={sendAgentRef}
            disabled={isPending}
            aria-haspopup="menu"
            aria-expanded={overlay === "jobs"}
            onClick={() => onOverlayChange(overlay === "jobs" ? null : "jobs")}
          >
            {strings.actions.sendAgent}
          </Button>
        )}
        {secondary === "approve" && security && !isNarrow && (
          <Button disabled={isPending} onClick={() => security(row)}>
            {strings.actions.security}
          </Button>
        )}
        {secondary === "approve" && approve && (
          <Button
            disabled={isPending}
            leadingVisual={isNarrow ? undefined : CheckIcon}
            onClick={() => approve(row)}
          >
            {strings.actions.approve}
          </Button>
        )}
      </div>

      {entry?.status === "failed" && (
        <div role="alert" className="fm-action-error">
          <XCircleFillIcon />
          <span>{strings.failure(entry.action, entry.failure)}</span>
          <IconButton
            icon={XIcon}
            size="small"
            variant="invisible"
            aria-label={strings.dismiss}
            onClick={onDismissFailure}
          />
        </div>
      )}

      {sendAgent && (
        <JobPicker
          open={overlay === "jobs"}
          onOpenChange={(open) => onOverlayChange(open ? "jobs" : null)}
          anchorRef={showsSendAgent ? sendAgentRef : primaryRef}
          onPick={(job) => sendAgent(row, job)}
        />
      )}
      <LockedHint
        open={overlay === "lockedHint"}
        onClose={() => onOverlayChange(null)}
        anchorRef={primaryRef}
        product={product}
        onConnect={onConnect}
      />
    </div>
  );
}
