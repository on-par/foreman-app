import type { ConnectFailure, DeviceCode, ToolStatus } from "@foreman-app/core";
import { Button, LinkButton, Spinner } from "@primer/react";
import type { ReactNode } from "react";
import { InstallPanel } from "../shell/InstallPanel";
import { strings } from "./strings";

export type ConnectStep =
  | {
      name: "choose";
      isAdopting: boolean;
      onAdopt: () => void;
      onConnect: () => void;
      /** Left out while there is no account to go back to. */
      onClose?: () => void;
    }
  | {
      name: "waiting";
      /** Null until GitHub has given one. */
      code: Pick<DeviceCode, "userCode" | "url"> | null;
      onCancel: () => void;
    }
  | { name: "reconnect"; login: string | null; onReconnect: () => void };

export interface ConnectPanelProps {
  /** Null while it is not known. */
  gh: ToolStatus | null;
  step: ConnectStep;
  /** Why the last attempt did not work. */
  failure: ConnectFailure["code"] | null;
  /** Looks for `gh` again, after the user has installed it. */
  onDetect: () => void;
  /** Writes the text to the clipboard. */
  onCopy: (text: string) => void;
}

/** Connects a GitHub account through the user's own `gh` (ADR 0008). */
export function ConnectPanel(props: ConnectPanelProps) {
  const { gh, step, failure, onDetect, onCopy } = props;
  if (gh?.installed === false)
    return (
      <Panel title={strings.title} body={strings.installBody}>
        <InstallPanel
          harness={strings.gitHubCli}
          guide={gh.install}
          onCopy={onCopy}
        />
        <Button onClick={onDetect}>{strings.checkAgain}</Button>
      </Panel>
    );

  const problem = failure && failure !== "cancelled" && (
    <p role="alert">{strings.failures[failure]}</p>
  );
  switch (step.name) {
    case "choose":
      return (
        <Panel title={strings.title} body={strings.chooseBody}>
          {problem}
          <div className="fm-connect-actions">
            <Button
              variant="primary"
              loading={step.isAdopting}
              loadingAnnouncement={strings.adopting}
              onClick={step.onAdopt}
            >
              {strings.adopt}
            </Button>
            <Button disabled={step.isAdopting} onClick={step.onConnect}>
              {strings.connect}
            </Button>
            {step.onClose && (
              <Button variant="invisible" onClick={step.onClose}>
                {strings.close}
              </Button>
            )}
          </div>
          {failure === "failed" && <SignInYourself onCopy={onCopy} />}
          <p className="fm-muted fm-small">{strings.privacy}</p>
        </Panel>
      );
    case "waiting":
      return (
        <Panel title={strings.waitingTitle}>
          <Waiting {...step} onCopy={onCopy} />
        </Panel>
      );
    case "reconnect":
      return (
        <Panel
          title={strings.signedOutTitle}
          body={strings.signedOutBody(step.login)}
        >
          {problem}
          <Button variant="primary" onClick={step.onReconnect}>
            {strings.reconnect}
          </Button>
        </Panel>
      );
  }
}

function Panel({
  title,
  body,
  children,
}: {
  title: string;
  body?: string;
  children: ReactNode;
}) {
  return (
    <section className="fm-card fm-empty" aria-label={title}>
      <h2>{title}</h2>
      {body && <p className="fm-muted">{body}</p>}
      {children}
    </section>
  );
}

function Waiting({
  code,
  onCancel,
  onCopy,
}: Extract<ConnectStep, { name: "waiting" }> &
  Pick<ConnectPanelProps, "onCopy">) {
  const cancel = <Button onClick={onCancel}>{strings.cancel}</Button>;
  if (!code)
    return (
      <>
        <Spinner srText={null} />
        <p role="status">{strings.starting}</p>
        {cancel}
      </>
    );
  const { userCode, url } = code;
  return (
    <>
      <p className="fm-muted">{strings.waitingBody}</p>
      <code className="fm-connect-code" aria-label={strings.codeLabel}>
        {userCode}
      </code>
      <p className="fm-muted">{url}</p>
      <div className="fm-connect-actions">
        <Button onClick={() => onCopy(userCode)}>{strings.copyCode}</Button>
        <LinkButton
          variant="primary"
          href={url}
          target="_blank"
          rel="noreferrer"
        >
          {strings.open}
        </LinkButton>
        {cancel}
      </div>
    </>
  );
}

/** For a `gh` that does not show its code to another app. */
function SignInYourself({ onCopy }: Pick<ConnectPanelProps, "onCopy">) {
  return (
    <>
      <p className="fm-muted">{strings.signInYourself}</p>
      <code className="fm-connect-command">{strings.signInCommand}</code>
      <Button size="small" onClick={() => onCopy(strings.signInCommand)}>
        {strings.copyCommand}
      </Button>
    </>
  );
}
