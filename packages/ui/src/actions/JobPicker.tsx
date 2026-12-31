import { ActionList, ActionMenu } from "@primer/react";
import { type RefObject, useId } from "react";
import type { JobType } from "@foreman-app/core";
import { strings } from "./strings";

const jobs: readonly JobType[] = [
  "implement",
  "resolveComments",
  "codeReview",
  "fix",
];

export interface JobPickerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The menu opens under it, and focus returns to it. */
  anchorRef: RefObject<HTMLElement | null>;
  onPick: (job: JobType) => void;
}

export function JobPicker({
  open,
  onOpenChange,
  anchorRef,
  onPick,
}: JobPickerProps) {
  const headingId = useId();
  return (
    <ActionMenu open={open} onOpenChange={onOpenChange} anchorRef={anchorRef}>
      <ActionMenu.Overlay align="end" aria-labelledby={headingId}>
        <div id={headingId} className="fm-job-heading">
          {strings.actions.sendAgent}
        </div>
        <ActionList>
          {jobs.map((job) => (
            <ActionList.Item key={job} onSelect={() => onPick(job)}>
              {strings.jobs[job]}
            </ActionList.Item>
          ))}
        </ActionList>
      </ActionMenu.Overlay>
    </ActionMenu>
  );
}
