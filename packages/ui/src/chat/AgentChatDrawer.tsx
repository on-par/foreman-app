import {
  CommentDiscussionIcon,
  SparkleFillIcon,
  XCircleFillIcon,
  XIcon,
} from "@primer/octicons-react";
import {
  Button,
  IconButton,
  Label,
  Spinner,
  Textarea,
  useFocusTrap,
  useOnEscapePress,
  VisuallyHidden,
} from "@primer/react";
import { type KeyboardEvent, useId, useRef, useState } from "react";
import { Markdown } from "../issues/Markdown";
import { type ChatAction, ChatConfirmCard } from "./ChatConfirmCard";
import { strings } from "./strings";

export interface ChatMessage {
  id: string;
  role: "user" | "agent";
  /** Markdown when the agent wrote it, else plain text. */
  text: string;
}

export type ChatStatus =
  /** Waiting for the user. With no messages, this is the empty state. */
  | { state: "idle" }
  /** `streaming` is while the last message still grows. */
  | { state: "thinking" | "streaming" | "error" }
  | { state: "awaitingConfirm"; action: ChatAction };

export interface AgentChatDrawerProps {
  messages: readonly ChatMessage[];
  status: ChatStatus;
  /** The harness that answers, and the profile whose login it uses. */
  harness: string;
  profile: string;
  /** Named in the second example prompt. */
  exampleRepo: string;
  /** Whether "Let chat take actions" is on. The main process enforces it. */
  canAct: boolean;
  onSend: (text: string) => void;
  /** Gets the id of the action the user saw. */
  onConfirm: (actionId: string) => void;
  onDismiss: (actionId: string) => void;
  /** Ask again after an error. */
  onRetry: () => void;
  onNewChat: () => void;
  /** Called for Esc and the close button. */
  onClose: () => void;
}

/**
 * Goes in the `drawer` slot of `AppShell`, and is open while it is mounted.
 * Focus stays in it, and goes back on close.
 */
export function AgentChatDrawer({
  messages,
  status,
  harness,
  profile,
  exampleRepo,
  canAct,
  onSend,
  onConfirm,
  onDismiss,
  onRetry,
  onNewChat,
  onClose,
}: AgentChatDrawerProps) {
  const titleId = useId();
  const drawerRef = useRef<HTMLDivElement>(null);
  const composerRef = useRef<HTMLTextAreaElement>(null);
  // Primer forgets what had focus when StrictMode mounts the drawer twice.
  const originRef = useRef(
    document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null,
  );
  const [draft, setDraft] = useState("");

  useFocusTrap({
    containerRef: drawerRef,
    initialFocusRef: composerRef,
    returnFocusRef: originRef,
  });
  useOnEscapePress(
    (event) => {
      // This Esc only cancels the input method's suggestion.
      if (event.isComposing) return;
      event.preventDefault();
      onClose();
    },
    [onClose],
  );

  const isEmpty = messages.length === 0 && status.state === "idle";
  const isBusy = status.state === "thinking" || status.state === "streaming";
  const canSend = !isBusy && draft.trim() !== "";

  /** For buttons that go away once pressed, which would drop focus. */
  const thenCompose = (action: () => void) => () => {
    composerRef.current?.focus();
    action();
  };
  const send = thenCompose(() => {
    if (!canSend) return;
    onSend(draft.trim());
    setDraft("");
  });
  const sendOnEnter = (event: KeyboardEvent) => {
    if (
      event.key !== "Enter" ||
      event.shiftKey ||
      event.nativeEvent.isComposing
    )
      return;
    event.preventDefault();
    send();
  };

  return (
    <div
      ref={drawerRef}
      role="dialog"
      aria-labelledby={titleId}
      className="fm-chat"
    >
      <header className="fm-chat-header">
        <CommentDiscussionIcon />
        <h2 id={titleId} className="fm-caps">
          {strings.title}
        </h2>
        <Label className="fm-caps fm-chat-beta">{strings.beta}</Label>
        <Button
          variant="invisible"
          size="small"
          className="fm-push"
          onClick={thenCompose(onNewChat)}
        >
          {strings.newChat}
        </Button>
        <IconButton
          variant="invisible"
          size="small"
          icon={XIcon}
          aria-label={strings.close}
          onClick={onClose}
        />
      </header>

      <div className="fm-chat-scroll">
        <div
          role="log"
          aria-label={strings.messages}
          // Announces an answer once, when it is complete.
          aria-busy={status.state === "streaming"}
          className="fm-chat-log"
        >
          {isEmpty && (
            <>
              <p className="fm-muted">{strings.intro}</p>
              <h3 className="fm-caps fm-small fm-muted">{strings.try}</h3>
              {strings.examples(exampleRepo).map((example) => (
                <button
                  key={example}
                  type="button"
                  className="fm-chat-example"
                  onClick={thenCompose(() => onSend(example))}
                >
                  {example}
                </button>
              ))}
            </>
          )}
          {messages.map(({ id, role, text }) => (
            <div key={id} className={`fm-chat-message fm-chat-${role}`}>
              <VisuallyHidden>
                {role === "user" ? strings.you : harness}:
              </VisuallyHidden>
              {role === "user" ? text : <Markdown source={text} />}
            </div>
          ))}
          {status.state === "thinking" && (
            <div className="fm-inline fm-muted">
              <Spinner size="small" srText={null} /> {strings.thinking}
            </div>
          )}
          {status.state === "awaitingConfirm" && (
            <ChatConfirmCard
              key={status.action.id}
              action={status.action}
              canAct={canAct}
              onConfirm={thenCompose(() => onConfirm(status.action.id))}
              onDismiss={thenCompose(() => onDismiss(status.action.id))}
            />
          )}
          {status.state === "error" && (
            <div role="alert" className="fm-chat-error">
              <XCircleFillIcon /> {strings.error}
              <Button size="small" onClick={thenCompose(onRetry)}>
                {strings.tryAgain}
              </Button>
            </div>
          )}
        </div>
      </div>

      <div className="fm-chat-composer">
        <Textarea
          ref={composerRef}
          block
          rows={3}
          resize="none"
          aria-label={strings.message}
          placeholder={strings.placeholder(harness)}
          value={draft}
          onChange={({ target }) => setDraft(target.value)}
          onKeyDown={sendOnEnter}
        />
        <div className="fm-chat-footer">
          <SparkleFillIcon size={12} className="fm-muted" />
          <span className="fm-muted fm-small">
            {strings.login(harness, profile)}
          </span>
          <Button
            className="fm-push"
            variant={isEmpty ? "default" : "primary"}
            disabled={!canSend}
            onClick={send}
          >
            {strings.send}
          </Button>
        </div>
      </div>
    </div>
  );
}
