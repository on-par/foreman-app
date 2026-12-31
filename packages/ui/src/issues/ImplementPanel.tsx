import type { ActionResult } from "@foreman-app/core";
import { SparkleFillIcon } from "@primer/octicons-react";
import { Button, Textarea } from "@primer/react";
import { useId, useState } from "react";
import type { AgentStatus } from "./core";
import { strings } from "./strings";
import { FailureNote, useSubmit } from "./useSubmit";

export interface ImplementPanelProps {
  issueNumber: number;
  status: AgentStatus;
  /** The harness's display name. */
  harness: string;
  onImplement: (issueNumber: number, notes: string) => Promise<ActionResult>;
}

/** Starts a run on this computer, so no cloud capability locks it. */
export function ImplementPanel({
  issueNumber,
  status,
  harness,
  onImplement,
}: ImplementPanelProps) {
  const titleId = useId();
  const busyId = useId();
  const [notes, setNotes] = useState("");
  const { isPending, failure, submit } = useSubmit(() =>
    onImplement(issueNumber, notes.trim()),
  );
  const isBusy = status.kind === "active";
  const text = strings.implement;

  return (
    <section className="fm-card fm-implement" aria-labelledby={titleId}>
      <h2 id={titleId}>{text.title(harness)}</h2>
      <p className="fm-muted">{text.body(issueNumber)}</p>
      <Textarea
        block
        rows={2}
        resize="vertical"
        aria-label={text.notes}
        placeholder={text.notes}
        disabled={isPending}
        value={notes}
        onChange={({ target }) => setNotes(target.value)}
      />
      <Button
        block
        className={isBusy ? undefined : "fm-brand-button"}
        leadingVisual={SparkleFillIcon}
        disabled={isBusy}
        aria-describedby={isBusy ? busyId : undefined}
        loading={isPending}
        onClick={() => void submit(() => setNotes(""))}
      >
        {text.title(harness)}
      </Button>
      {isBusy && (
        <p id={busyId} className="fm-muted fm-small">
          {text.busy}
        </p>
      )}
      <FailureNote failure={failure} />
    </section>
  );
}
