import type { ActionFailure, NormalizedPR } from "@foreman-app/core";
import {
  CheckCircleFillIcon,
  CircleSlashIcon,
  DotFillIcon,
  type Icon,
  SkipIcon,
  SyncIcon,
  XCircleFillIcon,
} from "@primer/octicons-react";
import { Button, Dialog, Label, Link, Spinner } from "@primer/react";
import { type RefObject, useEffect, useRef } from "react";
import type { CheckRun, CheckState, WorkflowRun } from "./core";
import { strings } from "./strings";

export type ChecksData =
  | { state: "loading" }
  | { state: "failed" }
  | {
      state: "ready";
      checks: readonly CheckRun[];
      runs: readonly WorkflowRun[];
    };

export type RerunState =
  { status: "pending" | "done" } | { status: "failed"; failure: ActionFailure };

export interface ChecksPanelProps {
  pr: NormalizedPR;
  data: ChecksData;
  onClose: () => void;
  /** Load the checks again after a failure. */
  onRetry: () => void;
  /** Gets the runs behind the failing checks. Leave out if not permitted. */
  onRerun?: (runs: readonly WorkflowRun[]) => void;
  /** The latest re-run. Clear it when fresh checks arrive. */
  rerun?: RerunState;
}

/** In the order the panel lists them. */
const states: readonly CheckState[] = [
  "failing",
  "cancelled",
  "pending",
  "passing",
  "skipped",
];
const icons: Record<CheckState, Icon> = {
  failing: XCircleFillIcon,
  cancelled: CircleSlashIcon,
  pending: DotFillIcon,
  passing: CheckCircleFillIcon,
  skipped: SkipIcon,
};

/** Failing first, and required before the rest within a state. */
const inOrder = (checks: readonly CheckRun[]) =>
  checks.toSorted(
    (a, b) =>
      states.indexOf(a.state) - states.indexOf(b.state) ||
      Number(b.isRequired) - Number(a.isRequired),
  );

/** Leaves out older failed runs that no longer decide a check. */
function rerunnableRuns(data: ChecksData): readonly WorkflowRun[] {
  if (data.state !== "ready") return [];
  const failing = data.checks.filter(({ state }) => state === "failing");
  return data.runs.filter(
    ({ id, isRerunnable }) =>
      isRerunnable && failing.some(({ workflow }) => workflow?.runId === id),
  );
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

function CheckItem({ check }: { check: CheckRun }) {
  const StateIcon = icons[check.state];
  return (
    <li className="fm-check">
      <span className={`fm-check-state fm-check-${check.state}`}>
        <StateIcon /> {strings.states[check.state]}
      </span>
      <span className="fm-check-name">
        {check.name}
        {check.workflow && (
          <span className="fm-check-workflow">{check.workflow.name}</span>
        )}
      </span>
      {check.isRequired && <Label>{strings.required}</Label>}
      {check.logUrl && (
        <Link
          href={check.logUrl}
          target="_blank"
          rel="noreferrer"
          aria-label={strings.viewLogsOf(check.name)}
        >
          {strings.viewLogs}
        </Link>
      )}
    </li>
  );
}

function Checks({ data, onRetry }: Pick<ChecksPanelProps, "data" | "onRetry">) {
  if (data.state === "loading") return <Spinner srText={strings.loading} />;
  if (data.state === "failed")
    return (
      <div role="alert" className="fm-checks-message">
        {strings.loadFailed}
        <Button onClick={onRetry}>{strings.tryAgain}</Button>
      </div>
    );
  if (data.checks.length === 0) return <div>{strings.empty}</div>;
  return (
    <ul className="fm-check-list">
      {inOrder(data.checks).map((check) => (
        <CheckItem key={check.id} check={check} />
      ))}
    </ul>
  );
}

/** The checks on a PR's head commit, in a dialog opened from the row menu. */
export function ChecksPanel({
  pr,
  data,
  onClose,
  onRetry,
  onRerun,
  rerun,
}: ChecksPanelProps) {
  const originRef = useRef<HTMLElement>(null);
  const runs = rerunnableRuns(data);

  return (
    <Dialog
      title={strings.title}
      subtitle={`${pr.repo.name} #${pr.number} · ${pr.title}`}
      width="large"
      onClose={onClose}
      returnFocusRef={originRef}
      footerButtons={[
        { content: strings.close, onClick: onClose, autoFocus: true },
        ...(onRerun && runs.length > 0
          ? [
              {
                content: strings.rerun,
                leadingVisual: SyncIcon,
                loading: rerun?.status === "pending",
                disabled: rerun?.status === "done",
                onClick: () => onRerun(runs),
              },
            ]
          : []),
      ]}
    >
      <FocusOrigin target={originRef} />
      <div className="fm-checks">
        {rerun?.status === "failed" && (
          <div role="alert" className="fm-checks-message fm-check-failing">
            <XCircleFillIcon /> {strings.failure(rerun.failure)}
          </div>
        )}
        {rerun?.status === "done" && (
          <div role="status">{strings.rerunStarted}</div>
        )}
        <Checks data={data} onRetry={onRetry} />
      </div>
    </Dialog>
  );
}
