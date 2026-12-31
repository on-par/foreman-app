import type { NormalizedPR, TriageRow } from "@foreman-app/core";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { RowMenu } from "../triage";
import { ChecksPanel, type ChecksPanelProps } from "./ChecksPanel";
import { checksMenuItems } from "./checksMenuItems";
import type { CheckRun, WorkflowRun } from "./core";

const pr: NormalizedPR = {
  id: "pr-214",
  repo: { owner: "tallgrass", name: "ledger-web" },
  number: 214,
  title: "Fix rounding in report totals",
  url: "https://github.com/tallgrass/ledger-web/pull/214",
  author: { login: "mrivera-dev", isBot: false },
  isDraft: false,
  headBranch: "mr/fix-rounding",
  baseBranch: "main",
  headSha: "1111111aaaa",
  additions: 1,
  deletions: 1,
  commentCount: 0,
  unresolvedThreads: 0,
  reviewDecision: "none",
  reviewers: [],
  reviewRequestedFromViewer: false,
  requiredChecks: "failing",
  optionalChecks: "none",
  mergeState: "blocked",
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

const check = (name: string, more: Partial<CheckRun> = {}): CheckRun => ({
  id: name,
  name,
  state: "failing",
  isRequired: false,
  workflow: { runId: "1", name: "Tests" },
  logUrl: `https://github.com/tallgrass/ledger-web/${name}`,
  ...more,
});
const run = (id: string, isRerunnable = true): WorkflowRun => ({
  id,
  name: "Tests",
  state: "failing",
  isRerunnable,
  logUrl: `https://github.com/tallgrass/ledger-web/actions/runs/${id}`,
});
const ready = (checks: CheckRun[], runs: WorkflowRun[] = [run("1")]) =>
  ({ state: "ready", checks, runs }) as const;

const setup = (props: Partial<ChecksPanelProps> = {}) =>
  render(
    <ChecksPanel
      pr={pr}
      data={ready([check("unit")])}
      onClose={() => {}}
      onRetry={() => {}}
      {...props}
    />,
  );
const rerunButton = () =>
  screen.queryByRole("button", { name: "Re-run failed checks" });

describe("ChecksPanel", () => {
  it("lists failing checks first, and required ones before the rest", () => {
    setup({
      data: ready([
        check("docs", { state: "skipped" }),
        check("lint", { state: "passing", isRequired: true }),
        check("deploy", { state: "pending" }),
        check("integration"),
        check("unit", { isRequired: true }),
        check("e2e", { state: "cancelled" }),
      ]),
    });

    const items = screen
      .getAllByRole("listitem")
      .map(({ textContent }) => textContent.trim());
    expect(items).toEqual([
      expect.stringMatching(/^Failing.*unit.*Required/),
      expect.stringMatching(/^Failing.*integration(?!.*Required)/),
      expect.stringMatching(/^Cancelled.*e2e/),
      expect.stringMatching(/^Pending.*deploy/),
      expect.stringMatching(/^Passing.*lint.*Required/),
      expect.stringMatching(/^Skipped.*docs/),
    ]);
  });

  it("links a check to its logs, when it has any", () => {
    setup({ data: ready([check("unit"), check("queue", { logUrl: null })]) });

    const links = screen.getAllByRole<HTMLAnchorElement>("link");
    expect(links.map(({ href }) => href)).toEqual([
      "https://github.com/tallgrass/ledger-web/unit",
    ]);
  });

  it("re-runs only the runs behind the failing checks", async () => {
    const onRerun = vi.fn();
    const checks = [
      check("unit"),
      check("lint", {
        state: "passing",
        workflow: { runId: "2", name: "Lint" },
      }),
    ];
    setup({ data: ready(checks, [run("1"), run("2")]), onRerun });

    await userEvent.click(rerunButton()!);

    expect(onRerun).toHaveBeenCalledExactlyOnceWith([run("1")]);
  });

  it.each<[string, Partial<ChecksPanelProps>]>([
    ["the host cannot re-run", { onRerun: undefined }],
    [
      "the run is not over",
      { data: ready([check("unit")], [run("1", false)]) },
    ],
    [
      "another service failed",
      { data: ready([check("x", { workflow: null })]) },
    ],
  ])("offers no re-run when %s", (_, props) => {
    setup({ onRerun: () => {}, ...props });

    expect(rerunButton()).toBeNull();
  });

  it("shows why a re-run failed, and can try again", async () => {
    const onRerun = vi.fn();
    setup({
      onRerun,
      rerun: {
        status: "failed",
        failure: { code: "refused", reason: "The run is too old." },
      },
    });

    expect(screen.getByRole("alert").textContent).toContain(
      "GitHub refused the re-run: The run is too old.",
    );
    await userEvent.click(rerunButton()!);
    expect(onRerun).toHaveBeenCalledTimes(1);
  });

  it.each(["pending", "done"] as const)(
    "does not re-run twice while the re-run is %s",
    async (status) => {
      const onRerun = vi.fn();
      setup({ onRerun, rerun: { status } });

      await userEvent.click(rerunButton()!);

      expect(onRerun).not.toHaveBeenCalled();
    },
  );

  it("does not pass off a failed load as a PR without checks", async () => {
    const onRetry = vi.fn();
    setup({ data: { state: "failed" }, onRetry });

    expect(screen.getByRole("alert").textContent).toContain(
      "Could not load the checks.",
    );
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });
});

describe("checksMenuItems", () => {
  function Host() {
    const [isOpen, setIsOpen] = useState(false);
    const items = checksMenuItems([], row, {
      canRerun: true,
      onOpen: () => setIsOpen(true),
    });
    return (
      <>
        <RowMenu title={pr.title} items={items} />
        {isOpen && (
          <ChecksPanel
            pr={pr}
            data={ready([check("unit")])}
            onClose={() => setIsOpen(false)}
            onRetry={() => {}}
          />
        )}
      </>
    );
  }

  it("opens the panel, which gives focus back to the row", async () => {
    render(<Host />);
    const user = userEvent.setup();
    const trigger = screen.getByRole("button", { name: /^More actions/ });

    await user.click(trigger);
    await user.click(
      screen.getByRole("menuitem", { name: "Re-run failed checks" }),
    );
    expect(screen.getByRole("dialog")).toBeTruthy();
    await user.keyboard("{Escape}");

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it("appears for a failing optional check, and not without failures", () => {
    const options = { canRerun: true, onOpen: () => {} };
    const itemsFor = (checks: Partial<NormalizedPR>) =>
      checksMenuItems([], { ...row, pr: { ...pr, ...checks } }, options);

    expect(
      itemsFor({ requiredChecks: "passing", optionalChecks: "failing" }),
    ).toHaveLength(1);
    expect(
      itemsFor({ requiredChecks: "passing", optionalChecks: "pending" }),
    ).toHaveLength(0);
  });
});
