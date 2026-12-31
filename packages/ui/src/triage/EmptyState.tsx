import { CheckCircleFillIcon, SearchIcon } from "@primer/octicons-react";
import type { ReactNode } from "react";

export function EmptyState({
  kind,
  title,
  body,
  action,
}: {
  kind: "done" | "noMatches";
  title: string;
  body?: string;
  action?: ReactNode;
}) {
  return (
    <section className="fm-card fm-empty" aria-label={title}>
      {kind === "done" ? (
        <CheckCircleFillIcon size={24} className="fm-status-ready" />
      ) : (
        <SearchIcon size={24} className="fm-muted" />
      )}
      <h2>{title}</h2>
      {body && <p className="fm-muted">{body}</p>}
      {action}
    </section>
  );
}
