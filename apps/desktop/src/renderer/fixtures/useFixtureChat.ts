import type { ChatMessage, ChatStatus } from "@foreman-app/ui";
import { useRef, useState } from "react";
import { DELAY_MS } from "./adapters";
import { chatAction, chatMessages } from "./chat";

const reply = chatMessages.filter(({ role }) => role === "agent");

/** A chat whose agent always offers to update two branches. */
export function useFixtureChat() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [status, setStatus] = useState<ChatStatus>({ state: "idle" });
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const onNewChat = () => {
    clearTimeout(timer.current);
    setMessages([]);
    setStatus({ state: "idle" });
  };
  const onSend = (text: string) => {
    const add = (added: readonly Omit<ChatMessage, "id">[]) =>
      setMessages((current) => [
        ...current,
        ...added.map((message, index) => ({
          ...message,
          id: String(current.length + index),
        })),
      ]);
    add([{ role: "user", text }]);
    setStatus({ state: "thinking" });
    timer.current = setTimeout(() => {
      add(reply);
      setStatus({ state: "awaitingConfirm", action: chatAction });
    }, DELAY_MS);
  };
  const settle = () => setStatus({ state: "idle" });
  return {
    messages,
    status,
    onNewChat,
    onSend,
    onConfirm: settle,
    onDismiss: settle,
    onRetry: settle,
  };
}
