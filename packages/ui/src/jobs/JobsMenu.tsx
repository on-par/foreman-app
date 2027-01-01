import { AnchoredOverlay, Button } from "@primer/react";
import { type RefObject, useId } from "react";
import { Chip, type Tone } from "../triage/Chip";
import type { JobSummary, JobsMenuModel } from "@foreman-app/core";
import { strings } from "./strings";

const tones: Record<JobSummary["state"], Tone> = {
  queued: "neutral",
  running: "info",
  blocked: "attention",
  succeeded: "success",
  failed: "danger",
  cancelled: "neutral",
  interrupted: "neutral",
};

export interface JobsMenuProps {
  open: boolean;
  onClose: () => void;
  /** The bell. The menu opens under it, and focus returns to it. */
  anchorRef: RefObject<HTMLElement | null>;
  menu: JobsMenuModel;
  now: Date;
  /** Without it the rows are not buttons. */
  onOpenJob?: (id: string) => void;
  /** Without it a waiting or running job has no Cancel button. */
  onCancelJob?: (id: string) => void;
  onMarkAllRead: () => void;
  history?: { count: number; onShow: () => void };
}

export function JobsMenu({
  open,
  onClose,
  anchorRef,
  menu: { active, ended, needsReview },
  now,
  onOpenJob,
  onCancelJob,
  onMarkAllRead,
  history,
}: JobsMenuProps) {
  const id = useId();
  const row = (job: JobsMenuModel["active" | "ended"][number]) => (
    <JobRow
      key={job.id}
      job={job}
      now={now}
      onOpen={onOpenJob && (() => onOpenJob(job.id))}
      onCancel={
        onCancelJob && !("elapsedMs" in job)
          ? () => onCancelJob(job.id)
          : undefined
      }
    />
  );
  return (
    <AnchoredOverlay
      open={open}
      onClose={onClose}
      anchorRef={anchorRef}
      renderAnchor={null}
      align="center"
      overlayProps={{ role: "dialog", "aria-labelledby": id }}
    >
      <div className="fm-jobs">
        <header className="fm-jobs-header">
          <h2 id={id}>{strings.title}</h2>
          <Button variant="link" onClick={onMarkAllRead}>
            {strings.markAllRead}
          </Button>
        </header>
        <div className="fm-jobs-list">
          {active.length > 0 && (
            <section>
              <h3 className="fm-jobs-heading">{strings.active}</h3>
              <ul>{active.map(row)}</ul>
            </section>
          )}
          {ended.length > 0 && (
            <section>
              <div className="fm-jobs-heading">
                <h3>{strings.needsReview}</h3>
                {needsReview.drafts > 0 && (
                  <span>{strings.totals(needsReview)}</span>
                )}
              </div>
              <ul>{ended.map(row)}</ul>
            </section>
          )}
          {active.length + ended.length === 0 && (
            <p className="fm-jobs-empty">{strings.empty}</p>
          )}
        </div>
        {history && (
          <footer className="fm-jobs-footer">
            <Button variant="link" onClick={history.onShow}>
              {strings.showHistory(history.count)}
            </Button>
          </footer>
        )}
      </div>
    </AnchoredOverlay>
  );
}

function elapsedMs(job: JobSummary, now: Date): number | null {
  if ("elapsedMs" in job) return job.elapsedMs;
  if ("startedAt" in job) return now.getTime() - Date.parse(job.startedAt);
  return null;
}

function JobRow({
  job,
  now,
  onOpen,
  onCancel,
}: {
  job: JobsMenuModel["active" | "ended"][number];
  now: Date;
  onOpen?: () => void;
  onCancel?: () => void;
}) {
  const elapsed = elapsedMs(job, now);
  const { repo, number, title } = job.target;
  const content = (
    <>
      <span className="fm-job-line">
        <span className="fm-job-type">{strings.types[job.type]}</span>
        <Chip tone={tones[job.state]}>{strings.states[job.state]}</Chip>
        {"toReview" in job && job.toReview > 0 && (
          <Chip tone="accent">{strings.toReview(job.toReview)}</Chip>
        )}
        {elapsed !== null && (
          <span className="fm-job-end">{strings.elapsed(elapsed)}</span>
        )}
      </span>
      {"finish" in job && job.finish && (
        <span>{strings.finish[job.finish]}</span>
      )}
      {"problem" in job && job.problem && <span>{job.problem}</span>}
      <span className="fm-job-line">
        <span className="fm-truncate">
          {repo} #{number} · {title}
        </span>
        <span className="fm-job-end">{strings.startedAs(job.profile)}</span>
      </span>
    </>
  );
  return (
    <li>
      {onOpen ? (
        <button type="button" className="fm-job" onClick={onOpen}>
          {content}
        </button>
      ) : (
        <div className="fm-job">{content}</div>
      )}
      {onCancel && (
        <Button
          size="small"
          className="fm-job-cancel"
          aria-label={strings.cancelJob(job.type, number)}
          onClick={onCancel}
        >
          {strings.cancel}
        </Button>
      )}
    </li>
  );
}
