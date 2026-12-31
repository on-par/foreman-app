import type { ActionResult } from "@foreman-app/core";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { StrictMode, useState } from "react";
import { describe, expect, it, vi } from "vitest";
import type { AgentStatus, IssueDetail as Issue } from "./core";
import { IssueDetail, type IssueDetailProps } from "./IssueDetail";
import { IssuesTable } from "./IssuesTable";

const now = new Date("2026-12-13T16:48:00Z");
const issue: Issue = {
  id: "issue-239",
  repo: { owner: "tallgrass", name: "ledger-web" },
  number: 239,
  title: "CSV import drops rows",
  url: "https://github.com/tallgrass/ledger-web/issues/239",
  author: { login: "tolu-dev", isBot: false },
  labels: ["bug"],
  assignees: [],
  updatedAt: "2026-12-13T14:48:00Z",
  latestRun: null,
  state: "open",
  body: "Rows are **skipped**.",
};
const none: AgentStatus = { kind: "none" };
const run = { id: "run", where: "local", pullRequestUrl: null } as const;
const ok: ActionResult = { ok: true };
const refused: ActionResult = {
  ok: false,
  failure: { code: "refused", reason: "This issue is locked." },
};

function setup(props: Partial<IssueDetailProps> = {}) {
  const spies = {
    onClose: vi.fn(),
    onComment: vi.fn(() => Promise.resolve(ok)),
    onImplement: vi.fn(() => Promise.resolve(ok)),
  };
  render(
    <IssueDetail
      issue={issue}
      status={none}
      now={now}
      harness="Codex"
      {...spies}
      {...props}
    />,
  );
  return { ...spies, user: userEvent.setup() };
}

const button = (name: string) =>
  screen.getByRole<HTMLButtonElement>("button", { name });
const notes = () =>
  screen.getByRole<HTMLTextAreaElement>("textbox", { name: /^Notes/ });
const comment = () =>
  screen.getByRole<HTMLTextAreaElement>("textbox", { name: /^Leave/ });

describe("implementing an issue", () => {
  it("starts the named harness on the issue, with the notes", async () => {
    const { user, onImplement } = setup({ harness: "OpenCode" });

    await user.type(notes(), "Keep the parser");
    await user.click(button("Implement with OpenCode"));

    expect(onImplement).toHaveBeenCalledExactlyOnceWith(239, "Keep the parser");
  });

  it("starts only one run when clicked twice", async () => {
    const onImplement = vi.fn(() => new Promise<ActionResult>(() => {}));
    const { user } = setup({ onImplement });

    await user.dblClick(button("Implement with Codex"));

    expect(onImplement).toHaveBeenCalledTimes(1);
  });

  it.each<AgentStatus>([
    { kind: "active", run: { ...run, state: "queued", position: 1 } },
    {
      kind: "active",
      run: { ...run, state: "running", startedAt: "2026-12-13T16:44:00Z" },
    },
    { kind: "active", run: { ...run, state: "blocked" } },
  ])("is off while a run is active, and says why", async (status) => {
    const { user, onImplement } = setup({ status });
    const implement = button("Implement with Codex");

    await user.click(implement);

    expect(onImplement).not.toHaveBeenCalled();
    const reasonId = implement.getAttribute("aria-describedby") ?? "";
    expect(document.getElementById(reasonId)?.textContent).toBe(
      "An agent is already on this issue.",
    );
  });

  it("can start again after a failed run", async () => {
    const { user, onImplement } = setup({ status: { kind: "failed" } });

    await user.click(button("Implement with Codex"));

    expect(onImplement).toHaveBeenCalledTimes(1);
  });

  it("says why a run did not start, and keeps the notes", async () => {
    const { user } = setup({ onImplement: () => Promise.resolve(refused) });

    await user.type(notes(), "Keep the parser");
    await user.click(button("Implement with Codex"));

    expect((await screen.findByRole("alert")).textContent).toContain(
      "This issue is locked.",
    );
    expect(notes().value).toBe("Keep the parser");
  });
});

describe("commenting", () => {
  it("sends the comment and empties the box", async () => {
    const { user, onComment } = setup();

    await user.type(comment(), "I can reproduce this");
    await user.click(button("Comment"));

    expect(onComment).toHaveBeenCalledExactlyOnceWith("I can reproduce this");
    expect(comment().value).toBe("");
  });

  it("keeps a comment that was not sent", async () => {
    const { user } = setup({ onComment: () => Promise.resolve(refused) });

    await user.type(comment(), "I can reproduce this");
    await user.click(button("Comment"));

    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(comment().value).toBe("I can reproduce this");
  });

  it("does not send a blank comment", async () => {
    const { user, onComment } = setup();

    await user.type(comment(), "  ");
    await user.click(button("Comment"));

    expect(onComment).not.toHaveBeenCalled();
  });

  it("offers attachments only when the host can take them", async () => {
    setup();
    expect(screen.queryByRole("button", { name: "Attach files" })).toBeNull();

    const onAttach = vi.fn();
    const { user } = setup({ onAttach });
    await user.click(button("Attach files"));
    expect(onAttach).toHaveBeenCalledTimes(1);
  });
});

describe("the modal", () => {
  function Host() {
    const [isOpen, setIsOpen] = useState(false);
    return (
      <>
        <IssuesTable
          rows={[{ issue, status: none }]}
          now={now}
          onOpen={() => setIsOpen(true)}
        />
        {isOpen && (
          <IssueDetail
            issue={issue}
            status={none}
            now={now}
            harness="Codex"
            onClose={() => setIsOpen(false)}
            onComment={() => Promise.resolve(ok)}
            onImplement={() => Promise.resolve(ok)}
          />
        )}
      </>
    );
  }

  it("closes on Esc and gives focus back to the row", async () => {
    render(<Host />, { wrapper: StrictMode });
    const user = userEvent.setup();
    const title = screen.getByRole("button", { name: /^CSV import/ });

    await user.click(title);
    const dialog = screen.getByRole("dialog", { name: /^CSV import/ });
    expect(dialog.contains(document.activeElement)).toBe(true);
    await user.type(notes(), "Half a note{Escape}");

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(title);
  });

  it("keeps focus inside while it is open", async () => {
    render(<Host />, { wrapper: StrictMode });
    const user = userEvent.setup();
    const title = screen.getByRole("button", { name: /^CSV import/ });
    await user.click(title);

    title.focus();

    expect(screen.getByRole("dialog").contains(document.activeElement)).toBe(
      true,
    );
  });
});
