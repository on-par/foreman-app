import {
  IssueClosedIcon,
  IssueOpenedIcon,
  LinkExternalIcon,
  MarkGithubIcon,
} from "@primer/octicons-react";
import { Dialog, Link } from "@primer/react";
import { type ReactNode, useId, useRef } from "react";
import { Chip } from "../triage/Chip";
import { AgentStatusCell } from "./AgentStatusCell";
import { CommentBox, type CommentBoxProps } from "./CommentBox";
import type { IssueDetail as Issue } from "@foreman-app/core";
import { ImplementPanel, type ImplementPanelProps } from "./ImplementPanel";
import { Markdown } from "./Markdown";
import { strings } from "./strings";

export interface IssueDetailProps
  extends CommentBoxProps,
    Omit<ImplementPanelProps, "issueNumber"> {
  issue: Issue;
  now: Date;
  /** Called for Esc and the close button. */
  onClose: () => void;
}

/** The issue as a modal. Focus stays in it, and goes back on close. */
export function IssueDetail({
  issue,
  now,
  onClose,
  onComment,
  onAttach,
  ...implement
}: IssueDetailProps) {
  const text = strings.detail;
  const titleRef = useRef<HTMLHeadingElement>(null);
  // Primer forgets what had focus when StrictMode mounts the dialog twice.
  const originRef = useRef(
    document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null,
  );
  const StateIcon = issue.state === "open" ? IssueOpenedIcon : IssueClosedIcon;
  return (
    <Dialog
      width="1220px"
      className="fm-issue-dialog"
      onClose={onClose}
      // A long issue is read from the top, so focus starts there.
      initialFocusRef={titleRef}
      returnFocusRef={originRef}
      renderHeader={({ dialogLabelId, dialogDescriptionId }) => (
        <Dialog.Header className="fm-issue-header">
          <div className="fm-issue-header-text">
            <div className="fm-inline">
              <MarkGithubIcon className="fm-muted" />
              <span className="fm-muted">
                {issue.repo.owner}/{issue.repo.name}
              </span>
              <Link href={issue.url} target="_blank" rel="noreferrer">
                {text.openInGitHub} <LinkExternalIcon size={12} />
              </Link>
            </div>
            <h1 ref={titleRef} id={dialogLabelId} tabIndex={-1}>
              {issue.title}{" "}
              <span className="fm-issue-number">#{issue.number}</span>
            </h1>
            <div id={dialogDescriptionId} className="fm-muted">
              <span className={`fm-issue-state fm-issue-state-${issue.state}`}>
                <StateIcon /> {text.state[issue.state]}
              </span>{" "}
              <strong>{issue.author.login}</strong>{" "}
              {text.opened(now.getTime() - Date.parse(issue.updatedAt))}
            </div>
          </div>
          <Dialog.CloseButton onClose={() => onClose()} />
        </Dialog.Header>
      )}
      renderBody={() => (
        <Dialog.Body className="fm-issue-body">
          <div className="fm-issue-main">
            <article className="fm-card">
              <h2 className="fm-issue-card-heading">{issue.author.login}</h2>
              {issue.body.trim() ? (
                <Markdown source={issue.body} />
              ) : (
                <p className="fm-markdown fm-muted">{text.noBody}</p>
              )}
            </article>
            <CommentBox onComment={onComment} onAttach={onAttach} />
          </div>
          <div className="fm-issue-side">
            <ImplementPanel {...implement} issueNumber={issue.number} />
            <SideSection title={text.labels}>
              {issue.labels.length === 0
                ? text.noLabels
                : issue.labels.map((label) => (
                    <Chip key={label} tone="info">
                      {label}
                    </Chip>
                  ))}
            </SideSection>
            <SideSection title={text.assignees}>
              {issue.assignees.map(({ login }) => login).join(", ") ||
                text.noAssignees}
            </SideSection>
            <SideSection title={text.status}>
              <AgentStatusCell
                status={implement.status}
                now={now}
                none={text.notStarted}
              />
            </SideSection>
          </div>
        </Dialog.Body>
      )}
    />
  );
}

function SideSection({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <section aria-labelledby={id}>
      <h2 id={id} className="fm-caps fm-small fm-muted">
        {title}
      </h2>
      <div className="fm-issue-side-content fm-muted">{children}</div>
    </section>
  );
}
