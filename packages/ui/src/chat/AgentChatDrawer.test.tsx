import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { StrictMode, useState } from "react";
import { describe, expect, it, vi } from "vitest";
import {
  AgentChatDrawer,
  type AgentChatDrawerProps,
  type ChatStatus,
} from "./AgentChatDrawer";
import type { ChatAction } from "./ChatConfirmCard";

const repo = { owner: "tallgrass", name: "ledger-api" };
const first = {
  id: "a",
  repo,
  number: 212,
  headBranch: "mr/a",
  baseBranch: "main",
};
const second = { ...first, id: "b", number: 226, headBranch: "mr/b" };
const waitingFor = (...prs: ChatAction["prs"]): ChatStatus => ({
  state: "awaitingConfirm",
  action: { id: "action-1", kind: "updateBranches", prs },
});
const awaitingConfirm = waitingFor(first, second);
const question = { id: "1", role: "user", text: "Update them" } as const;

function setup(props: Partial<AgentChatDrawerProps> = {}) {
  const spies = {
    onSend: vi.fn(),
    onConfirm: vi.fn(),
    onDismiss: vi.fn(),
    onRetry: vi.fn(),
    onNewChat: vi.fn(),
    onClose: vi.fn(),
  };
  const drawer = (changes: Partial<AgentChatDrawerProps> = {}) => (
    <AgentChatDrawer
      messages={[]}
      status={{ state: "idle" }}
      harness="Codex"
      profile="tallgrass"
      exampleRepo="ledger-api"
      canAct
      {...spies}
      {...props}
      {...changes}
    />
  );
  const { rerender } = render(drawer(), { wrapper: StrictMode });
  return {
    ...spies,
    user: userEvent.setup(),
    update: (changes: Partial<AgentChatDrawerProps>) =>
      rerender(drawer(changes)),
  };
}

const button = (name: string) => screen.getByRole("button", { name });
const composer = () =>
  screen.getByRole<HTMLTextAreaElement>("textbox", { name: "Message" });

describe("sending", () => {
  it("sends on Enter and empties the box", async () => {
    const { user, onSend } = setup();

    await user.type(composer(), "What is failing?{Enter}");

    expect(onSend).toHaveBeenCalledExactlyOnceWith("What is failing?");
    expect(composer().value).toBe("");
  });

  it("adds a line on Shift+Enter", async () => {
    const { user, onSend } = setup();

    await user.type(composer(), "One{Shift>}{Enter}{/Shift}two");

    expect(onSend).not.toHaveBeenCalled();
    expect(composer().value).toBe("One\ntwo");
  });

  it("does not send a blank message", async () => {
    const { user, onSend } = setup();

    await user.type(composer(), "  {Enter}");

    expect(onSend).not.toHaveBeenCalled();
  });

  it.each(["thinking", "streaming"] as const)(
    "keeps what is typed while the agent is %s",
    async (state) => {
      const { user, onSend } = setup({
        messages: [question],
        status: { state },
      });

      await user.type(composer(), "And then?{Enter}");

      expect(onSend).not.toHaveBeenCalled();
      expect(composer().value).toBe("And then?");
    },
  );

  it("sends an example prompt when it is clicked", async () => {
    const { user, onSend } = setup();

    await user.click(
      button("Update branches behind main on all my PRs in ledger-api."),
    );

    expect(onSend).toHaveBeenCalledExactlyOnceWith(
      "Update branches behind main on all my PRs in ledger-api.",
    );
  });
});

describe("an action that waits for the user", () => {
  it("lists every PR and starts on Not now", () => {
    setup({ messages: [question], status: awaitingConfirm });

    const card = screen.getByRole("group", { name: "Update 2 branches?" });
    expect(card.textContent).toContain("ledger-api #212 · mr/a");
    expect(card.textContent).toContain("ledger-api #226 · mr/b");
    expect(document.activeElement).toBe(button("Not now"));
  });

  it("moves to Not now when the card arrives, so Enter confirms nothing", async () => {
    const { user, update, onConfirm, onDismiss } = setup({
      messages: [question],
      status: { state: "thinking" },
    });

    update({ status: awaitingConfirm });
    await user.keyboard("{Enter}");

    expect(onConfirm).not.toHaveBeenCalled();
    expect(onDismiss).toHaveBeenCalledExactlyOnceWith("action-1");
  });

  it("confirms once, and only from the confirm button", async () => {
    const { user, onConfirm, onDismiss } = setup({
      messages: [question],
      status: awaitingConfirm,
    });

    await user.click(screen.getByText("ledger-api #212 · mr/a"));
    await user.type(composer(), "Yes{Enter}");
    expect(onConfirm).not.toHaveBeenCalled();

    await user.dblClick(button("Update 2 branches"));
    expect(onConfirm).toHaveBeenCalledExactlyOnceWith("action-1");
    expect(onDismiss).not.toHaveBeenCalled();
  });

  it("names the base branch only when every PR has the same one", () => {
    setup({
      status: waitingFor(first, { ...second, baseBranch: "release" }),
    });

    expect(screen.getByText(/up to date with its base branch/)).toBeTruthy();
  });

  it("cannot be confirmed while chat may not take actions", async () => {
    const { user, onDismiss } = setup({
      messages: [question],
      status: awaitingConfirm,
      canAct: false,
    });

    expect(screen.queryByRole("button", { name: /^Update/ })).toBeNull();
    await user.click(button("Not now"));
    expect(onDismiss).toHaveBeenCalledExactlyOnceWith("action-1");
  });
});

it("says that an answer failed and offers a retry", async () => {
  const { user, onRetry } = setup({
    messages: [question],
    status: { state: "error" },
  });

  expect(screen.getByRole("alert").textContent).toContain(
    "Something went wrong.",
  );
  await user.click(button("Try again"));

  expect(onRetry).toHaveBeenCalledTimes(1);
});

describe("focus", () => {
  function Host() {
    const [isOpen, setIsOpen] = useState(false);
    const [status, setStatus] = useState<ChatStatus>({ state: "idle" });
    const ignore = () => {};
    return (
      <>
        <button onClick={() => setIsOpen(true)}>Open chat</button>
        {isOpen && (
          <AgentChatDrawer
            messages={[]}
            status={status}
            harness="Codex"
            profile="tallgrass"
            exampleRepo="ledger-api"
            canAct
            onSend={() => setStatus(awaitingConfirm)}
            onConfirm={() => setStatus({ state: "error" })}
            onDismiss={ignore}
            onRetry={() => setStatus({ state: "thinking" })}
            onNewChat={ignore}
            onClose={() => setIsOpen(false)}
          />
        )}
      </>
    );
  }
  async function open() {
    render(<Host />, { wrapper: StrictMode });
    const user = userEvent.setup();
    const opener = button("Open chat");
    await user.click(opener);
    return { user, opener };
  }

  it("starts in the message box and stays in the drawer", async () => {
    const { opener } = await open();
    expect(document.activeElement).toBe(composer());

    opener.focus();

    expect(document.activeElement).toBe(composer());
  });

  it.each([
    [
      "Esc",
      (user: ReturnType<typeof userEvent.setup>) => user.keyboard("{Escape}"),
    ],
    [
      "Close",
      (user: ReturnType<typeof userEvent.setup>) => user.click(button("Close")),
    ],
  ])("goes back to the opener on %s", async (_, close) => {
    const { user, opener } = await open();

    await close(user);

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(opener);
  });

  it("returns to the message box when the pressed button goes away", async () => {
    const { user } = await open();

    await user.click(button("What is blocking this PR?"));
    expect(document.activeElement).toBe(button("Not now"));
    await user.click(button("Update 2 branches"));
    expect(document.activeElement).toBe(composer());
    await user.click(button("Try again"));
    expect(document.activeElement).toBe(composer());
  });
});
