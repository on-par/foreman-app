import type { NormalizedPR, TriageRow } from "@foreman-app/core";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { expect, it, vi } from "vitest";
import { RowMenu } from "../triage";
import { actionMenuItems } from "./actionMenuItems";
import { CloudLockedStrip } from "./CloudLockedStrip";
import {
  RowActions,
  type RowActionsProps,
  type RowOverlay,
} from "./RowActions";

const pr: NormalizedPR = {
  id: "pr-1",
  repo: { owner: "tallgrass", name: "ledger-web" },
  number: 1,
  title: "Fix rounding",
  url: "https://github.com/tallgrass/ledger-web/pull/1",
  author: { login: "mrivera-dev", isBot: false },
  isDraft: false,
  headBranch: "mr/fix-rounding",
  baseBranch: "main",
  headSha: "head-1",
  additions: 1,
  deletions: 1,
  commentCount: 0,
  unresolvedThreads: 0,
  reviewDecision: "none",
  reviewers: [],
  reviewRequestedFromViewer: false,
  requiredChecks: "failing",
  optionalChecks: "none",
  mergeState: "clean",
  behindBy: null,
  updatedAt: "2026-12-13T16:44:00Z",
  latestRun: null,
};
const row: TriageRow = {
  pr,
  group: "broken",
  reason: "checksFailing",
  role: "author",
  isFavorite: false,
};

/** A host with the row's buttons and its overflow menu. */
function setup(
  props: Partial<RowActionsProps>,
  menu: Parameters<typeof actionMenuItems>[1] = [],
) {
  function Host() {
    const [overlay, setOverlay] = useState<RowOverlay | null>(null);
    return (
      <>
        <RowActions
          row={row}
          primary="fix"
          secondary="sendAgent"
          handlers={{}}
          isNarrow={false}
          overlay={overlay}
          onOverlayChange={setOverlay}
          onDismissFailure={() => {}}
          product="Foreman"
          {...props}
        />
        <RowMenu
          title={pr.title}
          items={actionMenuItems([], menu, row, "fix", {
            sendAgent: () => setOverlay("jobs"),
            fixInCloud: () => setOverlay("lockedHint"),
          })}
        />
      </>
    );
  }
  render(<Host />);
  return userEvent.setup();
}

const openMenu = (user: ReturnType<typeof userEvent.setup>) =>
  user.click(screen.getByRole("button", { name: /^More actions/ }));

it("starts Fix at once, without a confirmation", async () => {
  const fix = vi.fn();
  const user = setup({ handlers: { fix } });

  await user.click(screen.getByRole("button", { name: "Fix" }));

  expect(fix).toHaveBeenCalledExactlyOnceWith(row);
  expect(screen.queryByRole("dialog")).toBeNull();
});

it("links to GitHub when the host does not support the action", () => {
  setup({ handlers: {} });

  expect(screen.queryByRole("button", { name: "Fix" })).toBeNull();
  expect(
    screen.getByRole("link", { name: "Open on GitHub" }).getAttribute("href"),
  ).toBe(pr.url);
});

it("sends the agent the user picks", async () => {
  const sendAgent = vi.fn();
  const user = setup({ handlers: { fix: vi.fn(), sendAgent } });

  await user.click(screen.getByRole("button", { name: "Send agent" }));
  expect(sendAgent).not.toHaveBeenCalled();
  await user.click(screen.getByRole("menuitem", { name: "Resolve comments" }));

  expect(sendAgent).toHaveBeenCalledExactlyOnceWith(row, "resolveComments");
});

it("opens the same picker from the overflow menu in a narrow list", async () => {
  const sendAgent = vi.fn();
  const user = setup(
    { isNarrow: true, handlers: { fix: vi.fn(), sendAgent } },
    ["sendAgent"],
  );

  expect(screen.queryByRole("button", { name: "Send agent" })).toBeNull();
  await openMenu(user);
  await user.click(screen.getByRole("menuitem", { name: "Send agent" }));
  await user.click(screen.getByRole("menuitem", { name: "Code review" }));

  expect(sendAgent).toHaveBeenCalledExactlyOnceWith(row, "codeReview");
});

it.each([
  ["merge", "Enter"],
  ["viewRun", ""],
] as const)(
  "with %s as main action, Merge shows the key '%s'",
  async (primary, key) => {
    render(
      <RowMenu
        title={pr.title}
        items={actionMenuItems([], ["merge"], row, primary, { merge: vi.fn() })}
      />,
    );
    await openMenu(userEvent.setup());

    expect(screen.getByRole("menuitem", { name: "Merge…" }).textContent).toBe(
      `Merge…${key}`,
    );
  },
);

it("explains the locked cloud item instead of running it", async () => {
  const onConnect = vi.fn();
  const user = setup({ handlers: { fix: vi.fn() }, onConnect }, ["fixInCloud"]);

  await openMenu(user);
  const item = screen.getByRole("menuitem", { name: /^Fix in cloud/ });
  expect(item.getAttribute("aria-disabled")).toBe("true");
  await user.click(item);

  expect(screen.getByRole("dialog", { name: "Cloud runs" })).toBeTruthy();
  expect(onConnect).not.toHaveBeenCalled();
  await user.click(screen.getByRole("button", { name: "Not now" }));
  expect(screen.queryByRole("dialog")).toBeNull();
});

it("shows why an action failed and lets the user try again or dismiss it", async () => {
  const quickUpdate = vi.fn();
  const onDismissFailure = vi.fn();
  const user = setup({
    primary: "quickUpdate",
    secondary: null,
    handlers: { quickUpdate },
    entry: {
      action: "quickUpdate",
      status: "failed",
      failure: { code: "refused", reason: "The branch is protected." },
    },
    onDismissFailure,
  });

  expect(screen.getByRole("alert").textContent).toContain(
    "GitHub refused: The branch is protected.",
  );
  await user.click(screen.getByRole("button", { name: "Update branch" }));
  expect(quickUpdate).toHaveBeenCalledTimes(1);
  await user.click(screen.getByRole("button", { name: "Dismiss" }));
  expect(onDismissFailure).toHaveBeenCalledTimes(1);
});

it("does not start an action twice", async () => {
  const quickUpdate = vi.fn();
  const user = setup({
    primary: "quickUpdate",
    secondary: null,
    handlers: { quickUpdate },
    entry: { action: "quickUpdate", status: "pending" },
  });

  await user.click(screen.getByRole("button", { name: /Update branch/ }));

  expect(quickUpdate).not.toHaveBeenCalled();
});

it("shows the cloud strip only while cloud runs are locked", () => {
  const strip = (cloudRuns: "on" | "locked" | "absent") => (
    <CloudLockedStrip
      capabilities={{ cloudRuns, agentChat: "off" }}
      product="Foreman"
      onConnect={() => {}}
    />
  );
  const { rerender } = render(strip("locked"));
  expect(screen.getByText("Cloud runs need a Foreman account.")).toBeTruthy();

  for (const cloudRuns of ["absent", "on"] as const) {
    rerender(strip(cloudRuns));
    expect(screen.queryByText(/cloud/i)).toBeNull();
    expect(screen.queryByRole("button")).toBeNull();
  }
});
