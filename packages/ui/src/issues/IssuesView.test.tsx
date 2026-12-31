import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { AgentStatus, IssueRow } from "./core";
import { type IssuesData, IssuesView } from "./IssuesView";

const now = new Date("2026-12-13T16:48:00Z");
const row = (number: number, title: string, status: AgentStatus): IssueRow => ({
  issue: {
    id: `issue-${number}`,
    repo: { owner: "tallgrass", name: "ledger-web" },
    number,
    title,
    url: `https://github.com/tallgrass/ledger-web/issues/${number}`,
    author: { login: "ana-dev", isBot: false },
    labels: ["bug"],
    assignees: [],
    updatedAt: "2026-12-13T14:48:00Z",
    latestRun: null,
  },
  status,
});
const run = { id: "run", where: "local", pullRequestUrl: null } as const;
const prUrl = "https://github.com/tallgrass/ledger-web/pull/244";
const rows = [
  row(241, "Remember the date range", { kind: "prOpened", url: prUrl }),
  row(239, "CSV import drops rows", {
    kind: "active",
    run: { ...run, state: "running", startedAt: "2026-12-13T16:44:00Z" },
  }),
  row(236, "Show the currency", {
    kind: "active",
    run: { ...run, state: "queued", position: 1 },
  }),
  row(233, "Saved views load twice", { kind: "failed" }),
  row(228, "Pick the first month", { kind: "none" }),
];

function setup(data: IssuesData = { state: "ready", rows, openCount: 14 }) {
  const spies = {
    onOpen: vi.fn(),
    onRepoChange: vi.fn(),
    onSearchChange: vi.fn(),
    onRefresh: vi.fn(),
  };
  render(
    <IssuesView
      data={data}
      now={now}
      repo="tallgrass/ledger-web"
      repos={["tallgrass/ledger-web", "tallgrass/ledger-api"]}
      search=""
      {...spies}
    />,
  );
  return { ...spies, user: userEvent.setup() };
}

describe("IssuesView", () => {
  it("opens the issue of the row that was clicked", async () => {
    const { user, onOpen } = setup();

    await user.click(screen.getByRole("button", { name: /^Saved views/ }));

    expect(onOpen).toHaveBeenCalledExactlyOnceWith(rows[3]?.issue);
  });

  it("says what the agent did on each issue", () => {
    setup();

    const statuses = screen
      .getAllByRole("row")
      .slice(1)
      .map((element) => within(element).getAllByRole("cell")[2]?.textContent);
    expect(statuses.map((text) => text?.trim())).toEqual([
      "PR opened",
      "Building 4m",
      "Queued",
      "Failed",
      "None",
    ]);
  });

  it("links to the PR without opening the issue", async () => {
    const { user, onOpen } = setup();
    const link = screen.getByRole("link", { name: "PR opened" });

    await user.click(link);

    expect(link.getAttribute("href")).toBe(prUrl);
    expect(onOpen).not.toHaveBeenCalled();
  });

  it("switches to another repo", async () => {
    const { user, onRepoChange } = setup();

    await user.click(screen.getByRole("button", { name: /ledger-web$/ }));
    await user.click(
      screen.getByRole("menuitemradio", { name: "tallgrass/ledger-api" }),
    );

    expect(onRepoChange).toHaveBeenCalledExactlyOnceWith(
      "tallgrass/ledger-api",
    );
  });

  it("offers to clear a filter that hides every issue", async () => {
    const { user, onSearchChange } = setup({
      state: "ready",
      rows: [],
      openCount: 14,
    });

    expect(
      screen.getByText("14 open issues in tallgrass/ledger-web"),
    ).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Clear filter" }));

    expect(onSearchChange).toHaveBeenCalledExactlyOnceWith("");
  });

  it("has no filter to clear when the repo has no open issues", () => {
    setup({ state: "ready", rows: [], openCount: 0 });

    expect(screen.getByText("Nothing open")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Clear filter" })).toBeNull();
  });
});
