import type {
  ActionFailure,
  MergeReadiness,
  NormalizedPR,
} from "@foreman-app/core";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { RowMenu } from "../triage";
import { actionMenuItems } from "./actionMenuItems";
import { ApproveConfirmDialog } from "./ApproveConfirmDialog";
import {
  MergeConfirmDialog,
  type MergeConfirmDialogProps,
} from "./MergeConfirmDialog";

const pr: NormalizedPR = {
  id: "pr-226",
  repo: { owner: "tallgrass", name: "ledger-web" },
  number: 226,
  title: "Add an audit log to exports",
  url: "https://github.com/tallgrass/ledger-web/pull/226",
  author: { login: "mrivera-dev", isBot: false },
  isDraft: false,
  headBranch: "mr/audit-log",
  baseBranch: "main",
  headSha: "1111111aaaa",
  additions: 1,
  deletions: 1,
  commentCount: 0,
  unresolvedThreads: 0,
  reviewDecision: "approved",
  reviewers: [],
  reviewRequestedFromViewer: false,
  requiredChecks: "passing",
  optionalChecks: "none",
  mergeState: "clean",
  behindBy: null,
  updatedAt: "2026-12-13T16:44:00Z",
  latestRun: null,
};
const readiness: MergeReadiness = {
  review: { ok: true, isRequired: true, count: 2 },
  checks: { ok: true, state: "passing" },
  conflicts: { ok: true, state: "none" },
};
const failed = (failure: ActionFailure) =>
  ({ action: "merge", status: "failed", failure }) as const;
const headMoved = "The PR changed since you looked. Refresh and check again.";

function setup(props: Partial<MergeConfirmDialogProps> = {}) {
  const spies = { onMerge: vi.fn(), onCancel: vi.fn(), onRefresh: vi.fn() };
  const dialog = (more: Partial<MergeConfirmDialogProps>) => (
    <MergeConfirmDialog
      pr={pr}
      readiness={readiness}
      {...spies}
      {...props}
      {...more}
    />
  );
  const { rerender } = render(dialog({}));
  return {
    ...spies,
    user: userEvent.setup(),
    update: (more: Partial<MergeConfirmDialogProps>) => rerender(dialog(more)),
  };
}

const button = (name: string) =>
  screen.getByRole<HTMLButtonElement>("button", { name });

describe("MergeConfirmDialog", () => {
  it("says what will merge, and how", () => {
    setup();

    const text = screen.getByRole("dialog").textContent;
    for (const part of [
      "Add an audit log to exports",
      "#226",
      "ledger-web · mr/audit-log → main",
      "Commit 1111111",
      "Approved by 2 reviewers",
      "Required checks pass",
      "No conflicts with main",
      "Squash and merge",
    ])
      expect(text).toContain(part);
  });

  it("merges the commit the user saw, once they confirm", async () => {
    const { user, onMerge } = setup();
    expect(onMerge).not.toHaveBeenCalled();

    await user.click(button("Merge pull request"));

    expect(onMerge).toHaveBeenCalledExactlyOnceWith("1111111aaaa");
  });

  it("says that nobody has to review, instead of calling it approved", () => {
    const review = { ok: true, isRequired: false, count: 0 };
    setup({ readiness: { ...readiness, review } });
    expect(screen.getByText("No review required")).toBeTruthy();
    expect(screen.queryByText("Approved")).toBeNull();
  });

  it.each(["{Enter}", "{Escape}"])(
    "merges nothing when %s is the first key",
    async (key) => {
      const { user, onMerge, onCancel } = setup();

      await user.keyboard(key);

      expect(onCancel).toHaveBeenCalledTimes(1);
      expect(onMerge).not.toHaveBeenCalled();
    },
  );

  it.each<[string, Partial<MergeReadiness>]>([
    ["Not approved yet", { review: { ok: false, isRequired: true, count: 0 } }],
    [
      "Required checks are failing",
      { checks: { ok: false, state: "failing" } },
    ],
    ["Conflicts with main", { conflicts: { ok: false, state: "conflict" } }],
  ])("does not merge while it says: %s", async (reason, line) => {
    const { user, onMerge } = setup({ readiness: { ...readiness, ...line } });

    expect(screen.getByText(reason)).toBeTruthy();
    await user.click(button("Merge pull request"));
    expect(onMerge).not.toHaveBeenCalled();
  });

  it("shows GitHub's reason and tries again", async () => {
    const { user, onMerge } = setup({
      entry: failed({ code: "refused", reason: "A review is missing." }),
    });

    expect(screen.getByRole("alert").textContent).toContain(
      "Not merged: A review is missing.",
    );
    await user.click(button("Try again"));
    expect(onMerge).toHaveBeenCalledExactlyOnceWith("1111111aaaa");
  });

  it("makes the user look again when GitHub says the head moved", async () => {
    const { user, update, onMerge, onRefresh } = setup({
      entry: failed({ code: "headMoved" }),
    });

    expect(screen.getByRole("alert").textContent).toContain(headMoved);
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
    await user.click(button("Refresh"));
    expect(onRefresh).toHaveBeenCalledTimes(1);
    expect(onMerge).not.toHaveBeenCalled();

    update({ entry: undefined, pr: { ...pr, headSha: "2222222bbbb" } });
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByText("Commit 2222222")).toBeTruthy();
    await user.click(button("Merge pull request"));
    expect(onMerge).toHaveBeenCalledExactlyOnceWith("2222222bbbb");
  });

  it("does not swap the commit when a refresh lands under the dialog", async () => {
    const { user, update, onMerge } = setup();

    update({ pr: { ...pr, headSha: "2222222bbbb" } });

    expect(screen.getByRole("alert").textContent).toContain(headMoved);
    expect(screen.getByText("Commit 1111111")).toBeTruthy();
    await user.click(button("Refresh"));
    expect(onMerge).not.toHaveBeenCalled();
    expect(screen.getByText("Commit 2222222")).toBeTruthy();
  });

  it("gives focus back to the overflow menu that opened it", async () => {
    function Host() {
      const [isOpen, setIsOpen] = useState(false);
      const row = {
        pr,
        group: "attention",
        reason: "readyToMerge",
        role: "author",
        isFavorite: false,
      } as const;
      return (
        <>
          <RowMenu
            title={pr.title}
            items={actionMenuItems([], ["merge"], row, "merge", {
              merge: () => setIsOpen(true),
            })}
          />
          {isOpen && (
            <MergeConfirmDialog
              pr={pr}
              readiness={readiness}
              onMerge={() => {}}
              onCancel={() => setIsOpen(false)}
              onRefresh={() => {}}
            />
          )}
        </>
      );
    }
    render(<Host />);
    const user = userEvent.setup();
    const trigger = screen.getByRole("button", { name: /^More actions/ });

    await user.click(trigger);
    await user.click(screen.getByRole("menuitem", { name: "Merge…" }));
    expect(screen.getByRole("dialog")).toBeTruthy();
    await user.keyboard("{Escape}");

    expect(document.activeElement).toBe(trigger);
  });

  it("does not merge twice", async () => {
    const { user, onMerge } = setup({
      entry: { action: "merge", status: "pending" },
    });

    await user.click(button("Merge pull request"));

    expect(onMerge).not.toHaveBeenCalled();
  });
});

describe("ApproveConfirmDialog", () => {
  it("posts nothing until the user confirms", async () => {
    const onConfirm = vi.fn();
    render(
      <ApproveConfirmDialog
        pr={pr}
        onConfirm={onConfirm}
        onCancel={() => {}}
        onRefresh={() => {}}
      />,
    );
    expect(onConfirm).not.toHaveBeenCalled();

    await userEvent.click(button("Approve pull request"));

    expect(onConfirm).toHaveBeenCalledExactlyOnceWith("1111111aaaa");
  });
});
