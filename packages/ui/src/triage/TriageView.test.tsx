import type {
  GroupName,
  NormalizedPR,
  TriageGroup,
  TriageRow,
  TriageViewModel,
} from "@foreman-app/core";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { baseMenuItems } from "./RowMenu";
import {
  type TriageData,
  TriageView,
  type TriageViewProps,
} from "./TriageView";

const now = new Date("2026-12-13T16:48:00Z");
const updatedAt = "2026-12-13T16:44:00Z";

function row(
  number: number,
  classification: Pick<TriageRow, "group" | "reason">,
  pr: Partial<NormalizedPR> = {},
): TriageRow {
  return {
    ...classification,
    role: "author",
    isFavorite: false,
    pr: {
      id: `pr-${number}`,
      repo: { owner: "tallgrass", name: "ledger-web" },
      number,
      title: `Change ${number}`,
      url: `https://github.com/tallgrass/ledger-web/pull/${number}`,
      author: { login: "mrivera-dev", isBot: false },
      isDraft: false,
      headBranch: `change-${number}`,
      baseBranch: "main",
      headSha: "head",
      additions: 1,
      deletions: 1,
      commentCount: 0,
      unresolvedThreads: 0,
      reviewDecision: "none",
      reviewers: [],
      reviewRequestedFromViewer: false,
      requiredChecks: "passing",
      optionalChecks: "none",
      mergeState: "clean",
      behindBy: null,
      updatedAt,
      latestRun: null,
      ...pr,
    },
  } as TriageRow;
}

const broken = (number: number, pr?: Partial<NormalizedPR>) =>
  row(number, { group: "broken", reason: "checksFailing" }, pr);
const quiet = (number: number, pr?: Partial<NormalizedPR>) =>
  row(number, { group: "quiet", reason: "waitingOnReviewers" }, pr);

function group(
  name: GroupName,
  rows: TriageRow[],
  shown = rows.length,
): TriageGroup {
  return {
    name,
    rows,
    visibleRows: rows.slice(0, shown),
    hiddenCount: rows.length - shown,
    isExpanded: shown === rows.length,
  };
}

function viewModel(groups: TriageGroup[]): TriageViewModel {
  const all = groups.flatMap(({ rows }) => rows).length;
  return {
    groups,
    stats: {
      all,
      ready: 2,
      attention: 0,
      broken: 0,
      awaiting: 0,
      draft: 0,
      stale: 0,
    },
    tabCounts: { all, mine: 0, reviewing: 0, favorites: 0 },
    mutedCount: 0,
    needsUpdatingCount: 1,
  };
}

const ready = (...groups: TriageGroup[]): TriageData => ({
  state: "ready",
  view: viewModel(groups),
  updatedAt,
});

const ignore = () => {};
const defaults: Omit<TriageViewProps, "data"> = {
  now,
  org: "tallgrass",
  product: "Foreman",
  filters: {
    tab: "all",
    stat: "all",
    sort: "attention",
    hideDrafts: false,
    search: "",
  },
  onFiltersChange: ignore,
  onStatClick: ignore,
  onClearFilters: ignore,
  onRefresh: ignore,
  collapsedGroups: [],
  onToggleGroup: ignore,
  onShowMore: ignore,
  selectedIds: [],
  onSelectionChange: ignore,
  onToggleFavorite: ignore,
  menuItems: () => [],
};

/** Renders with a host that remembers the selection. */
function setup(props: Partial<TriageViewProps> & { data: TriageData }) {
  function Host() {
    const [selectedIds, onSelectionChange] = useState<string[]>([]);
    return (
      <TriageView
        {...defaults}
        selectedIds={selectedIds}
        onSelectionChange={onSelectionChange}
        {...props}
      />
    );
  }
  render(<Host />);
  return userEvent.setup();
}

const region = (name: string) => within(screen.getByRole("region", { name }));

describe("groups", () => {
  it("lists each PR once, under its own group", () => {
    setup({
      data: ready(
        group("broken", [broken(1), broken(2)]),
        group("quiet", [quiet(3)]),
      ),
    });

    expect(screen.getAllByRole("link", { name: /^Change/ })).toHaveLength(3);
    expect(
      region("Broken")
        .getAllByRole("link", { name: /^Change/ })
        .map((link) => link.textContent),
    ).toEqual(["Change 1", "Change 2"]);
    expect(
      region("Nothing for you right now").getByRole("link", {
        name: "Change 3",
      }),
    ).toBeTruthy();
  });

  it("does not draw a group the view model left out", () => {
    setup({ data: ready(group("quiet", [quiet(3)])) });

    expect(screen.queryByRole("region", { name: "Broken" })).toBeNull();
  });

  it("hides the rows of a collapsed group and asks the host to open it", async () => {
    const onToggleGroup = vi.fn();
    const user = setup({
      data: ready(group("broken", [broken(1)])),
      collapsedGroups: ["broken"],
      onToggleGroup,
    });

    expect(screen.queryByRole("link", { name: "Change 1" })).toBeNull();
    await user.click(
      screen.getByRole("button", { name: /Broken/, expanded: false }),
    );
    expect(onToggleGroup).toHaveBeenCalledWith("broken");
  });

  it("reveals the hidden rows with Show N more", async () => {
    const rows = [quiet(1), quiet(2), quiet(3)];
    function Host() {
      const [shown, setShown] = useState(1);
      return (
        <TriageView
          {...defaults}
          data={ready(group("quiet", rows, shown))}
          onShowMore={() => setShown(rows.length)}
        />
      );
    }
    render(<Host />);

    expect(screen.queryByRole("link", { name: "Change 3" })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Show 2 more" }));

    expect(screen.getByRole("link", { name: "Change 3" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /^Show/ })).toBeNull();
  });
});

describe("stat cards", () => {
  it("reports the card's id, and again to clear it", async () => {
    const onStatClick = vi.fn();
    const user = setup({ data: ready(), onStatClick });
    const card = screen.getByRole("button", { name: /Ready to merge/ });

    await user.click(card);
    await user.click(card);

    expect(onStatClick.mock.calls).toEqual([["ready"], ["ready"]]);
  });
});

describe("rows", () => {
  it("names the status and the run in words", () => {
    setup({
      data: ready(
        group("broken", [
          broken(1, {
            latestRun: {
              id: "run",
              where: "local",
              state: "running",
              startedAt: "2026-12-13T16:42:00Z",
            },
          }),
        ]),
        group("quiet", [
          quiet(2, {
            latestRun: {
              id: "run",
              where: "local",
              state: "queued",
              position: 2,
            },
          }),
          quiet(3, { isDraft: true }),
        ]),
      ),
    });

    expect(region("Broken").getByLabelText("Broken")).toBeTruthy();
    expect(region("Broken").getByText("Building 6m")).toBeTruthy();
    const others = region("Nothing for you right now");
    expect(others.getByLabelText("Waiting")).toBeTruthy();
    expect(others.getByLabelText("Draft")).toBeTruthy();
    expect(others.getByText("Queued, 2nd in line")).toBeTruthy();
  });

  it("shows every reason that applies, not only the one that placed the PR", () => {
    setup({
      data: ready(
        group("broken", [
          broken(1, {
            requiredChecks: "failing",
            mergeState: "conflict",
          }),
          broken(2, {
            requiredChecks: "failing",
            mergeState: "behind",
            behindBy: 3,
          }),
        ]),
      ),
    });

    expect(screen.getAllByText("checks failing")).toHaveLength(2);
    expect(screen.getByText("merge conflict")).toBeTruthy();
    expect(screen.getByText("3 behind main")).toBeTruthy();
  });

  it("links to GitHub unless the host supplies the actions", () => {
    setup({
      data: ready(group("quiet", [quiet(1), quiet(2)])),
      renderActions: ({ pr }) =>
        pr.number === 2 ? <button type="button">Merge</button> : undefined,
    });

    const links = screen.getAllByRole("link", { name: "Open on GitHub" });
    expect(links.map((link) => link.getAttribute("href"))).toEqual([
      "https://github.com/tallgrass/ledger-web/pull/1",
    ]);
    expect(screen.getByRole("button", { name: "Merge" })).toBeTruthy();
  });

  it("runs an overflow item on the row whose menu is open", async () => {
    const onMute = vi.fn<(row: TriageRow) => void>();
    const user = setup({
      data: ready(group("quiet", [quiet(1), quiet(2)])),
      menuItems: (item) =>
        baseMenuItems(item, {
          onMute,
          onCopyLink: ignore,
          onToggleFavorite: ignore,
          onHideRepo: ignore,
        }),
    });

    await user.click(
      screen.getByRole("button", { name: "More actions for Change 2" }),
    );
    await user.click(
      screen.getByRole("menuitem", { name: "Mute until it changes" }),
    );

    expect(onMute.mock.calls.map(([{ pr }]) => pr.number)).toEqual([2]);
  });

  it("shows the shortcuts that work, and only the items the host supports", async () => {
    const user = setup({
      data: ready(group("quiet", [quiet(1)])),
      menuItems: (item) =>
        baseMenuItems(item, {
          onMute: ignore,
          onCopyLink: ignore,
          onToggleFavorite: ignore,
        }),
    });

    await user.click(
      screen.getByRole("button", { name: "More actions for Change 1" }),
    );

    expect(
      screen.getAllByRole("menuitem").map((item) => item.textContent),
    ).toEqual([
      "Open on GitHubo",
      "Copy link",
      "Favoritef",
      "Mute until it changes",
    ]);
    // The key is not part of the name.
    expect(screen.getByRole("menuitem", { name: "Favorite" })).toBeTruthy();
  });
});

describe("selection", () => {
  const checked = () =>
    screen
      .getAllByRole<HTMLInputElement>("checkbox", { name: /^Select Change/ })
      .filter((box) => box.checked)
      .map((box) => box.getAttribute("aria-label"));

  it("selects a range across groups with Shift", async () => {
    const user = setup({
      data: ready(
        group("broken", [broken(1), broken(2)]),
        group("quiet", [quiet(3), quiet(4)]),
      ),
    });

    await user.click(screen.getByRole("checkbox", { name: "Select Change 2" }));
    await user.keyboard("{Shift>}");
    await user.click(screen.getByRole("checkbox", { name: "Select Change 4" }));
    await user.keyboard("{/Shift}");

    expect(checked()).toEqual([
      "Select Change 2",
      "Select Change 3",
      "Select Change 4",
    ]);
  });

  it("selects and clears only the rows on screen with Select all", async () => {
    const onSelectionChange = vi.fn();
    const user = setup({
      data: ready(
        group("broken", [broken(1)]),
        group("quiet", [quiet(2), quiet(3)], 1),
      ),
      collapsedGroups: ["broken"],
      onSelectionChange,
    });

    await user.click(screen.getByRole("checkbox", { name: "Select all" }));

    expect(onSelectionChange).toHaveBeenCalledWith(["pr-2"]);
  });
});

describe("filters", () => {
  it("leaves out the controls the host does not support", () => {
    setup({ data: ready() });

    for (const name of [
      "Draft reviews for me",
      "Auto update my PRs",
      "Any access",
      "1 needs updating",
    ])
      expect(screen.queryByText(name)).toBeNull();
  });

  it("offers to clear filters that match nothing", async () => {
    const onClearFilters = vi.fn();
    const view = viewModel([]);
    const user = setup({
      data: {
        state: "ready",
        updatedAt,
        view: { ...view, stats: { ...view.stats, all: 4 } },
      },
      onClearFilters,
    });

    expect(screen.queryByText("Nothing open")).toBeNull();
    await user.click(screen.getByRole("button", { name: "Clear filters" }));
    expect(onClearFilters).toHaveBeenCalledTimes(1);
  });
});

describe("data states", () => {
  it("keeps the stale rows while GitHub limits requests", () => {
    setup({
      data: {
        state: "rateLimited",
        view: viewModel([group("broken", [broken(1)])]),
        updatedAt,
        retryAt: "2026-12-13T16:50:41Z",
      },
    });

    expect(
      screen.getByText(/Showing the list from 4m ago\. Trying again in 2:41\./),
    ).toBeTruthy();
    expect(
      region("Broken").getByRole("link", { name: "Change 1" }),
    ).toBeTruthy();
  });

  it("refreshes only when GitHub allows it again", () => {
    const retryAt = "2026-12-13T16:50:41Z";
    const data: TriageData = {
      state: "rateLimited",
      view: viewModel([]),
      updatedAt,
      retryAt,
    };
    const refresh = () =>
      screen.getByRole<HTMLButtonElement>("button", { name: "Refresh" });
    const { rerender } = render(<TriageView {...defaults} data={data} />);
    expect(refresh().disabled).toBe(true);

    rerender(<TriageView {...defaults} data={data} now={new Date(retryAt)} />);
    expect(refresh().disabled).toBe(false);
  });

  it("offers exactly one way to reconnect", async () => {
    const onReconnect = vi.fn();
    const user = setup({ data: { state: "disconnected", onReconnect } });

    const enabled = screen
      .getAllByRole<HTMLButtonElement>("button")
      .filter((button) => !button.disabled);
    expect(enabled.map((button) => button.textContent)).toEqual([
      "Reconnect GitHub",
    ]);
    await user.click(screen.getByRole("button", { name: "Reconnect GitHub" }));
    expect(onReconnect).toHaveBeenCalledTimes(1);
  });

  it("does not claim everything is closed when PRs are muted", () => {
    setup({
      data: {
        state: "ready",
        updatedAt,
        view: { ...viewModel([]), mutedCount: 2 },
      },
    });

    expect(screen.getByText(/^2 muted pull requests come back/)).toBeTruthy();
    expect(screen.queryByText(/is merged or closed/)).toBeNull();
  });
});
