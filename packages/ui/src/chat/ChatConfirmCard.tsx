import type { NormalizedPR } from "@foreman-app/core";
import { AlertIcon } from "@primer/octicons-react";
import { Button } from "@primer/react";
import { useEffect, useId, useRef, useState } from "react";
import { strings } from "./strings";

export interface ChatAction {
  id: string;
  kind: "updateBranches";
  /** Every PR the action changes. */
  prs: readonly Pick<
    NormalizedPR,
    "id" | "repo" | "number" | "headBranch" | "baseBranch"
  >[];
}

export interface ChatConfirmCardProps {
  action: ChatAction;
  /** Without it the card has no confirm button. */
  canAct: boolean;
  onConfirm: () => void;
  onDismiss: () => void;
}

/** Asks before chat changes anything. It takes one answer; key it by action. */
export function ChatConfirmCard({
  action,
  canAct,
  onConfirm,
  onDismiss,
}: ChatConfirmCardProps) {
  const titleId = useId();
  const notNowRef = useRef<HTMLButtonElement>(null);
  const [isAnswered, setIsAnswered] = useState(false);
  const text = strings.actions[action.kind](action.prs);

  useEffect(() => notNowRef.current?.focus(), []);

  const answer = (callback: () => void) => () => {
    setIsAnswered(true);
    callback();
  };

  return (
    <>
      <div role="group" aria-labelledby={titleId} className="fm-chat-card">
        <div id={titleId} className="fm-chat-card-title">
          <AlertIcon /> {text.title}
        </div>
        <div>{text.description}</div>
        <ul className="fm-list fm-chat-card-prs">
          {action.prs.map((pr) => (
            <li key={pr.id}>
              {pr.repo.name} #{pr.number} · {pr.headBranch}
            </li>
          ))}
        </ul>
        <div className="fm-chat-card-buttons">
          {canAct && (
            <Button
              variant="primary"
              disabled={isAnswered}
              onClick={answer(onConfirm)}
            >
              {text.confirm}
            </Button>
          )}
          <Button
            ref={notNowRef}
            disabled={isAnswered}
            onClick={answer(onDismiss)}
          >
            {strings.notNow}
          </Button>
        </div>
      </div>
      <p className="fm-muted fm-small">
        {canAct ? strings.untilConfirm : strings.readOnly}
      </p>
    </>
  );
}
