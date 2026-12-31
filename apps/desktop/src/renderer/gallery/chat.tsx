import {
  AppShell,
  baseMenuItems,
  SideNav,
  TopBar,
  TriageView,
} from "@foreman-app/ui";
import {
  buildTriage,
  fixtureNow,
  fixturePRs,
  fixtureUiState,
  fixtureViewer,
} from "@foreman-app/core";
import { Checkbox, FormControl, SegmentedControl, Stack } from "@primer/react";
import { useState } from "react";
import * as chat from "@foreman-app/ui";
import { chatAction, chatMessages, ledgerApi } from "../fixtures/chat";

const statuses: chat.ChatStatus[] = [
  { state: "idle" },
  { state: "thinking" },
  { state: "streaming" },
  {
    state: "awaitingConfirm",
    action: chatAction,
  },
  { state: "error" },
];
const titles: Record<chat.ChatStatus["state"], string> = {
  idle: "Empty",
  thinking: "Thinking",
  streaming: "Streaming",
  awaitingConfirm: "Awaiting confirm",
  error: "Error",
};

const ignore = () => {};
const view = buildTriage(fixturePRs, fixtureViewer, fixtureUiState, fixtureNow);

/** The drawer beside the triage list, in every state. */
export function ChatPage() {
  const [isOpen, setIsOpen] = useState(true);
  const [canAct, setCanAct] = useState(true);
  const [status, setStatus] = useState<chat.ChatStatus>({ state: "idle" });
  const [sent, setSent] = useState<chat.ChatMessage[]>([]);

  const show = (next: chat.ChatStatus) => {
    setStatus(next);
    setSent(
      next.state === "idle"
        ? []
        : chatMessages.slice(0, next.state === "thinking" ? 1 : 2),
    );
  };
  const send = (text: string) => {
    setSent([...sent, { id: String(sent.length + 1), role: "user", text }]);
    setStatus({ state: "thinking" });
  };

  return (
    <AppShell
      topBar={
        <TopBar
          brand="Foreman"
          org="tallgrass"
          onOpenChat={() => setIsOpen(!isOpen)}
        />
      }
      sideNav={
        <SideNav
          collapsed
          onToggle={ignore}
          current="pullRequests"
          onOpen={{ pullRequests: ignore, issues: ignore }}
        />
      }
      drawer={
        isOpen && (
          <chat.AgentChatDrawer
            messages={sent}
            status={status}
            harness="Codex"
            profile="tallgrass"
            exampleRepo={ledgerApi.name}
            canAct={canAct}
            onSend={send}
            onConfirm={() => setStatus({ state: "thinking" })}
            onDismiss={() => setStatus({ state: "idle" })}
            onRetry={() => setStatus({ state: "thinking" })}
            onNewChat={() => show({ state: "idle" })}
            onClose={() => setIsOpen(false)}
          />
        )
      }
    >
      <Stack>
        <SegmentedControl
          aria-label="Chat state"
          onChange={(index) => show(statuses[index] ?? { state: "idle" })}
        >
          {statuses.map(({ state }) => (
            <SegmentedControl.Button
              key={state}
              selected={state === status.state}
            >
              {titles[state]}
            </SegmentedControl.Button>
          ))}
        </SegmentedControl>
        <FormControl layout="horizontal">
          <Checkbox
            checked={canAct}
            onChange={({ target }) => setCanAct(target.checked)}
          />
          <FormControl.Label>Let chat take actions</FormControl.Label>
        </FormControl>
        <TriageView
          data={{ state: "ready", view, updatedAt: fixtureNow.toISOString() }}
          now={fixtureNow}
          org="tallgrass"
          product="Foreman"
          filters={fixtureUiState}
          onFiltersChange={ignore}
          onStatClick={ignore}
          onClearFilters={ignore}
          onRefresh={ignore}
          collapsedGroups={[]}
          onToggleGroup={ignore}
          onShowMore={ignore}
          selectedIds={[]}
          onSelectionChange={ignore}
          onToggleFavorite={ignore}
          menuItems={(row) =>
            baseMenuItems(row, {
              onCopyLink: ignore,
              onToggleFavorite: ignore,
              onMute: ignore,
              onHideRepo: ignore,
            })
          }
        />
      </Stack>
    </AppShell>
  );
}
