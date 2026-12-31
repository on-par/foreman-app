import type { TriageRow } from "@foreman-app/core";
import { VisuallyHidden } from "@primer/react";
import { useState } from "react";
import { statusOf, type TriageData } from "../triage";
import { strings as triage } from "../triage/strings";
import { strings } from "./strings";

/** Past this many changes in one update, only their number is announced. */
const MAX_CHANGES = 3;

export interface LiveRegionProps {
  /** The same data and time `TriageView` gets. */
  data: TriageData;
  now: Date;
}

/**
 * Tells screen readers about refreshes and state changes, without interrupting.
 * Keep it mounted: a region that arrives with its text is often not read.
 */
export function LiveRegion({ data, now }: LiveRegionProps) {
  const [last, setLast] = useState({ data, message: "", count: 0 });
  if (data !== last.data) {
    const message = announcement(last.data, data, now);
    setLast({
      data,
      message: message || last.message,
      count: message ? last.count + 1 : last.count,
    });
  }
  return (
    <VisuallyHidden role="status">
      {/* A new element each time, so the same words are read again. */}
      <span key={last.count}>{last.message}</span>
    </VisuallyHidden>
  );
}

function announcement(prev: TriageData, next: TriageData, now: Date): string {
  const isNewState = next.state !== prev.state;
  if (next.state === "loading") return isNewState ? triage.summary.loading : "";
  if (next.state === "disconnected")
    return isNewState ? triage.states.disconnected : "";
  if (next.state === "failed") return isNewState ? triage.states.failed : "";

  const before = "view" in prev ? prev : null;
  const parts: string[] = [];
  if (next.state === "rateLimited") {
    if (isNewState) parts.push(triage.states.rateLimited);
  } else if (isNewState || next.updatedAt !== before?.updatedAt) {
    parts.push(strings.refreshed(next.view.stats.all));
  }

  const old = new Map(before && rowsOf(before).map((row) => [row.pr.id, row]));
  const changes = rowsOf(next).flatMap((row) => {
    const was = old.get(row.pr.id);
    const state = was && changedState(was, row, now);
    return state ? [strings.changed(row.pr.title, state)] : [];
  });
  return [
    ...parts,
    ...(changes.length > MAX_CHANGES
      ? [strings.manyChanged(changes.length)]
      : changes),
  ].join(" ");
}

const rowsOf = ({ view }: Extract<TriageData, { view: unknown }>) =>
  view.groups.flatMap(({ rows }) => rows);

/** The row's new run state or status in words, or undefined when it kept both. */
function changedState(
  was: TriageRow,
  row: TriageRow,
  now: Date,
): string | undefined {
  const run = row.pr.latestRun;
  if (run && run.state !== was.pr.latestRun?.state) return triage.run(run, now);
  const status = statusOf(row);
  return status === statusOf(was) ? undefined : triage.status[status];
}
