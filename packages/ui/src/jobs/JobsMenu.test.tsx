import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useRef, useState } from "react";
import { expect, it, vi } from "vitest";
import { TopBar } from "../shell";
import type { JobsMenuModel } from "@foreman-app/core";
import { JobsMenu, type JobsMenuProps } from "./JobsMenu";

const base = {
  where: "local",
  profile: "tallgrass",
  unread: true,
} as const;
const menu: JobsMenuModel = {
  unread: 2,
  active: [
    {
      ...base,
      id: "review-7",
      type: "codeReview",
      state: "running",
      startedAt: "2026-12-13T16:46:12Z",
      target: { repo: "ledger-web", number: 7, title: "Translate emails" },
    },
  ],
  ended: [
    {
      ...base,
      id: "fix-1",
      type: "fix",
      state: "succeeded",
      elapsedMs: 53_000,
      toReview: 0,
      finish: "fixPushed",
      target: { repo: "ledger-web", number: 1, title: "Fix rounding" },
    },
    {
      ...base,
      id: "resolve-2",
      type: "resolveComments",
      state: "succeeded",
      elapsedMs: 3_840_000,
      toReview: 1,
      finish: "commentsResolved",
      target: { repo: "ledger-web", number: 2, title: "Report date" },
    },
  ],
  needsReview: { drafts: 1, jobs: 1 },
};

/** Keeps the unread count and the open state, like the app does. */
function Host(props: Partial<JobsMenuProps>) {
  const bell = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [unread, setUnread] = useState(menu.unread);
  return (
    <>
      <TopBar
        brand="Foreman"
        jobsUnread={unread}
        jobsButtonRef={bell}
        onOpenJobs={() => setOpen(!open)}
      />
      <JobsMenu
        open={open}
        onClose={() => setOpen(false)}
        anchorRef={bell}
        menu={{ ...menu, unread }}
        now={new Date("2026-12-13T16:48:00Z")}
        onOpenJob={vi.fn()}
        onMarkAllRead={() => setUnread(0)}
        {...props}
      />
    </>
  );
}

async function openMenu(props: Partial<JobsMenuProps> = {}) {
  const user = userEvent.setup();
  render(<Host {...props} />);
  await user.click(screen.getByRole("button", { name: /^Jobs/ }));
  return { user, dialog: await screen.findByRole("dialog", { name: "Jobs" }) };
}

it("marks all read and clears the badge on the bell", async () => {
  const { user } = await openMenu();
  expect(screen.getByText("2")).toBeTruthy();
  await user.click(screen.getByRole("button", { name: "Mark all read" }));
  expect(screen.queryByText("2")).toBeNull();
});

it("opens the job of the row that is clicked", async () => {
  const onOpenJob = vi.fn();
  const { user } = await openMenu({ onOpenJob });
  await user.click(screen.getByRole("button", { name: /Report date/ }));
  expect(onOpenJob).toHaveBeenCalledExactlyOnceWith("resolve-2");
});

it("says how each job went, for how long and as which profile", async () => {
  const { dialog } = await openMenu();
  const rows = within(dialog)
    .getAllByRole("listitem")
    .map((row) => row.textContent);
  expect(rows).toEqual([
    "Code reviewrunning1m 48sledger-web #7 · Translate emailsStarted as tallgrass",
    "Fixdone53sFix pushed. Review the PR.ledger-web #1 · Fix roundingStarted as tallgrass",
    "Resolve commentsdone1 to review1h 4mComments resolved. See the PR.ledger-web #2 · Report dateStarted as tallgrass",
  ]);
  expect(within(dialog).getByText("1 draft across 1 job")).toBeTruthy();
});

it("has no button on a row when the host cannot open jobs", async () => {
  const { dialog } = await openMenu({ onOpenJob: undefined });
  expect(within(dialog).getByText(/Report date/)).toBeTruthy();
  expect(screen.queryByRole("button", { name: /Report date/ })).toBeNull();
});

it("cancels an active job, and offers that for no ended one", async () => {
  const onCancelJob = vi.fn();
  const { user } = await openMenu({ onCancelJob });
  const buttons = screen.getAllByRole("button", { name: /^Cancel/ });
  expect(buttons).toHaveLength(1);
  await user.click(buttons[0] as HTMLElement);
  expect(onCancelJob).toHaveBeenCalledExactlyOnceWith("review-7");
});

it("offers the history only when the host has one", async () => {
  const onShow = vi.fn();
  const { user } = await openMenu({ history: { count: 40, onShow } });
  await user.click(screen.getByRole("button", { name: "Show history (40)" }));
  expect(onShow).toHaveBeenCalledOnce();
});

it("has no history button without a handler", async () => {
  await openMenu();
  expect(screen.queryByRole("button", { name: /Show history/ })).toBeNull();
});

it("closes on Esc and gives focus back to the bell", async () => {
  const { user } = await openMenu();
  await user.keyboard("{Escape}");
  expect(screen.queryByRole("dialog")).toBeNull();
  await waitFor(() => {
    expect(document.activeElement).toBe(
      screen.getByRole("button", { name: /^Jobs/ }),
    );
  });
});
