import type {
  CloudFailure,
  CloudOutcome,
  CloudQueue,
  CloudRepo,
  CloudRun,
  CloudRunFilter,
  CloudStatus,
} from "@foreman-app/core";
import { XCircleFillIcon } from "@primer/octicons-react";
import {
  Button,
  Dialog,
  FormControl,
  Link,
  Select,
  Spinner,
  TextInput,
} from "@primer/react";
import { type ReactNode, useEffect, useEffectEvent, useState } from "react";
import { Chip, type Tone } from "../triage/Chip";
import "./cloud.css";
import { ConnectDialog } from "./ConnectDialog";
import { strings } from "./strings";
import {
  type CloudActionRequest,
  type CloudAnswer,
  useCloudAction,
} from "./useCloudAction";
import { useRead } from "./useRead";

/** The service sends no events, so an open panel asks again. */
const POLL_MS = 30_000;

export interface CloudPanelProps {
  status: CloudStatus;
  /** The host's product name. */
  product: string;
  /** Null when it worked. */
  onConnect: (key: string) => Promise<CloudFailure | null>;
  onDisconnect: () => void;
  repositories: () => Promise<CloudOutcome<readonly CloudRepo[]>>;
  queue: (repo: CloudRepo) => Promise<CloudOutcome<CloudQueue>>;
  runs: (filter: CloudRunFilter) => Promise<CloudOutcome<readonly CloudRun[]>>;
  act: (request: CloudActionRequest) => Promise<CloudAnswer>;
}

/** Connects Foreman Cloud, then shows its queue and runs. */
export function CloudPanel(props: CloudPanelProps) {
  const { status, product, onConnect, onDisconnect } = props;
  const [isConnecting, setIsConnecting] = useState(false);
  if (status.connected)
    return (
      <section className="fm-cloud" aria-label={strings.title}>
        <header className="fm-cloud-heading">
          <h2>{strings.title}</h2>
          <Button onClick={onDisconnect}>{strings.disconnect}</Button>
        </header>
        <Connected {...props} />
      </section>
    );
  return (
    <section className="fm-card fm-empty" aria-label={strings.title}>
      <h2>{strings.title}</h2>
      <p className="fm-muted">{strings.needsAccount(product)}</p>
      <Button variant="primary" onClick={() => setIsConnecting(true)}>
        {strings.connect(product)}
      </Button>
      {isConnecting && (
        <ConnectDialog
          product={product}
          onConnect={onConnect}
          onClose={() => setIsConnecting(false)}
        />
      )}
    </section>
  );
}

const fullName = ({ owner, name }: CloudRepo) => `${owner}/${name}`;

function Connected(props: CloudPanelProps) {
  const repositories = useRead("repositories", props.repositories);
  const [chosen, setChosen] = useState<string>();
  const repos = repositories.value ?? [];
  const repo = repos.find((each) => fullName(each) === chosen) ?? repos[0];

  return (
    <>
      <Problem failure={repositories.failure} />
      {repositories.failure && (
        <div>
          <Button onClick={repositories.reload}>{strings.refresh}</Button>
        </div>
      )}
      {!repositories.value && !repositories.failure && (
        <Spinner srText={strings.loading} />
      )}
      {repositories.value && !repo && (
        <p className="fm-muted">{strings.noRepositories}</p>
      )}
      {repo && (
        <>
          <FormControl>
            <FormControl.Label>{strings.repository}</FormControl.Label>
            <Select
              value={fullName(repo)}
              onChange={({ target }) => setChosen(target.value)}
            >
              {repos.map((each) => (
                <Select.Option key={fullName(each)} value={fullName(each)}>
                  {fullName(each)}
                </Select.Option>
              ))}
            </Select>
          </FormControl>
          <Repository key={fullName(repo)} {...props} repo={repo} />
        </>
      )}
    </>
  );
}

function Repository({
  repo,
  act,
  ...read
}: CloudPanelProps & { repo: CloudRepo }) {
  const queue = useRead("queue", () => read.queue(repo));
  const runs = useRead("runs", () => read.runs({ repo }));
  const [issue, setIssue] = useState("");
  const reload = () => {
    queue.reload();
    runs.reload();
  };
  const poll = useEffectEvent(reload);
  useEffect(() => {
    const timer = setInterval(() => poll(), POLL_MS);
    return () => clearInterval(timer);
  }, []);
  const action = useCloudAction(act, () => {
    setIssue("");
    reload();
  });

  const number = /^[1-9]\d{0,8}$/.test(issue) ? Number(issue) : null;
  const isBlocked = action.isPending;
  const onIssue = (name: "startCloudRun" | "addToCloudQueue") => () => {
    if (number) action.start({ action: name, issue: { repo, number } });
  };

  return (
    <>
      <div className="fm-cloud-actions">
        <TextInput
          aria-label={strings.issueNumber}
          placeholder={strings.issueNumber}
          inputMode="numeric"
          leadingVisual="#"
          value={issue}
          onChange={({ target }) => setIssue(target.value.trim())}
        />
        <Button
          variant="primary"
          disabled={!number || isBlocked}
          onClick={onIssue("startCloudRun")}
        >
          {strings.start}
        </Button>
        <Button
          disabled={!number || isBlocked}
          onClick={onIssue("addToCloudQueue")}
        >
          {strings.addToQueue}
        </Button>
        <Button variant="invisible" onClick={reload}>
          {strings.refresh}
        </Button>
      </div>
      {action.problem && <Alert>{action.problem}</Alert>}

      <List title={strings.queue} empty={strings.queueEmpty} {...queue}>
        {queue.value?.items.map(({ issueNumber, title }) => (
          <li key={issueNumber}>
            <span className="fm-cloud-name">
              {title} <span className="fm-muted">#{issueNumber}</span>
            </span>
            <Button
              size="small"
              aria-label={strings.removeLabel(issueNumber)}
              disabled={isBlocked}
              onClick={() =>
                action.start({
                  action: "removeFromCloudQueue",
                  issue: { repo, number: issueNumber },
                })
              }
            >
              {strings.remove}
            </Button>
          </li>
        ))}
      </List>
      <List title={strings.runs} empty={strings.runsEmpty} {...runs}>
        {runs.value?.map((run) => (
          <Run
            key={run.id}
            run={run}
            isBlocked={isBlocked}
            onStop={() =>
              action.start({ action: "stopCloudRun", runId: run.id })
            }
          />
        ))}
      </List>

      {action.question && (
        <ConfirmCloudAction
          {...action.question}
          isPending={action.isPending}
          onConfirm={action.confirm}
          onCancel={action.cancel}
        />
      )}
    </>
  );
}

const tones: Record<CloudRun["state"], Tone> = {
  queued: "neutral",
  running: "info",
  blocked: "attention",
  succeeded: "success",
  failed: "danger",
  cancelled: "neutral",
  interrupted: "attention",
};
const canStop = ({ state }: CloudRun) =>
  state === "queued" || state === "running" || state === "blocked";

function Run({
  run,
  isBlocked,
  onStop,
}: {
  run: CloudRun;
  isBlocked: boolean;
  onStop: () => void;
}) {
  const { title, issueNumber, state, startedAt, pullRequestUrl } = run;
  const number = issueNumber === null ? "" : `#${issueNumber}`;
  return (
    <li>
      <Chip tone={tones[state]}>{strings.states[state]}</Chip>
      <span className="fm-cloud-name">
        {title || (number ? "" : run.id)}{" "}
        <span className="fm-muted">{number}</span>
      </span>
      {startedAt && (
        <time className="fm-muted fm-small" dateTime={startedAt}>
          {new Date(startedAt).toLocaleString()}
        </time>
      )}
      {pullRequestUrl && (
        <Link href={pullRequestUrl} target="_blank" rel="noreferrer">
          {strings.openPullRequest}
        </Link>
      )}
      {canStop(run) && (
        <Button
          size="small"
          aria-label={strings.stopLabel(title || number || run.id)}
          disabled={isBlocked}
          onClick={onStop}
        >
          {strings.stop}
        </Button>
      )}
    </li>
  );
}

/** What was read, and why the newest try failed, if it did. */
function List({
  title,
  empty,
  value,
  failure,
  children,
}: {
  title: string;
  empty: string;
  value: unknown;
  failure: CloudFailure | null;
  children: readonly ReactNode[] | undefined;
}) {
  return (
    <section className="fm-card fm-cloud-list" aria-label={title}>
      <h3>{title}</h3>
      <Problem failure={failure} />
      {value === null && !failure && <Spinner srText={strings.loading} />}
      {children?.length === 0 && <p className="fm-muted">{empty}</p>}
      {children && children.length > 0 && <ul>{children}</ul>}
    </section>
  );
}

const Problem = ({ failure }: { failure: CloudFailure | null }) =>
  failure && <Alert>{strings.failure(failure)}</Alert>;

const Alert = ({ children }: { children: string }) => (
  <p role="alert" className="fm-action-error">
    <XCircleFillIcon /> {children}
  </p>
);

/** Shows what the host is about to do, and not what the panel asked for. */
function ConfirmCloudAction({
  summary: { action, target, title },
  isPending,
  onConfirm,
  onCancel,
}: Extract<CloudAnswer, { status: "confirm" }> & {
  isPending: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const text = strings.confirmation(action);
  return (
    <Dialog
      title={text.title}
      onClose={onCancel}
      footerButtons={[
        {
          content: strings.cancel,
          onClick: onCancel,
          disabled: isPending,
          autoFocus: true,
        },
        {
          content: text.confirm,
          buttonType: "primary",
          loading: isPending,
          onClick: onConfirm,
        },
      ]}
    >
      {title && <p>{title}</p>}
      {target && (
        <p>
          {fullName(target.repo)} #{target.number}
        </p>
      )}
    </Dialog>
  );
}
