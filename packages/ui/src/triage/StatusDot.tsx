import type { TriageRow } from "@foreman-app/core";
import {
  AlertFillIcon,
  CheckCircleFillIcon,
  CircleIcon,
  DotFillIcon,
  type Icon,
  XCircleFillIcon,
} from "@primer/octicons-react";
import { strings } from "./strings";

export type Status = keyof typeof strings.status;

/** One shape per status, so color is never the only signal. */
const icons: Record<Status, Icon> = {
  broken: XCircleFillIcon,
  needsYou: AlertFillIcon,
  ready: CheckCircleFillIcon,
  waiting: DotFillIcon,
  draft: CircleIcon,
};

export function statusOf({ group, reason, pr }: TriageRow): Status {
  if (group === "broken") return "broken";
  if (pr.isDraft) return "draft";
  if (reason === "readyToMerge") return "ready";
  return group === "attention" ? "needsYou" : "waiting";
}

export function StatusDot({ status }: { status: Status }) {
  const StatusIcon = icons[status];
  return (
    <span className={`fm-status-${status}`} title={strings.status[status]}>
      <StatusIcon size={12} aria-label={strings.status[status]} />
    </span>
  );
}
