import { ClockIcon, LinkExternalIcon } from "@primer/octicons-react";
import { Link } from "@primer/react";
import { Chip } from "../triage/Chip";
import { RunBadge } from "../triage/RunBadge";
import type { AgentStatus } from "@foreman-app/core";
import { strings } from "./strings";

export function AgentStatusCell({
  status,
  now,
  none,
}: {
  status: AgentStatus;
  now: Date;
  /** What to say when no agent has worked on the issue. */
  none: string;
}) {
  switch (status.kind) {
    case "none":
      return <span className="fm-muted">{none}</span>;
    case "failed":
      return <span className="fm-issue-failed">{strings.status.failed}</span>;
    case "prOpened":
      return status.url === null ? (
        strings.status.prOpened
      ) : (
        <Link
          className="fm-issue-pr"
          href={status.url}
          target="_blank"
          rel="noreferrer"
        >
          {strings.status.prOpened} <LinkExternalIcon size={12} />
        </Link>
      );
    case "active":
    case "stopped":
      return status.run.state === "queued" ? (
        <Chip tone="neutral" icon={<ClockIcon size={12} />}>
          {strings.status.queued}
        </Chip>
      ) : (
        <RunBadge run={status.run} now={now} />
      );
  }
}
