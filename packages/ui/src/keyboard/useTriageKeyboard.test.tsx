import type {
  GroupName,
  NormalizedPR,
  TriageGroup,
  TriageRow,
} from "@foreman-app/core";
import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import {
  baseMenuItems,
  type Filters,
  type TriageData,
  TriageView,
} from "../triage";
import { ShortcutDialog } from "./ShortcutDialog";
import { type TriageKeyboard, useTriageKeyboard } from "./useTriageKeyboard";

const now = new Date("2026-12-13T16:48:00Z");

function row(
  number: number,
  name: GroupName,
  pr: Partial<NormalizedPR> = {},
): TriageRow {
  return {
    group: name,
    reason: name === "broken" ? "checksFailing" : "waitingOnReviewers",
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
      updatedAt: "2026-12-13T16:44:00Z",
      latestRun: null,
      ...pr,
    },
  } as TriageRow;
}

const group = (name: GroupName, rows: TriageRow[]): TriageGroup => ({
  name,
  rows,
  visibleRows: rows,
  hiddenCount: 0,
  isExpanded: true,
});

function ready(...groups: TriageGroup[]): TriageData {
  const all = groups.flatMap(({ rows }) => rows).length;
  return {
    state: "ready",
    updatedAt: now.toISOString(),
    view: {
      groups,
      stats: {
        all,
        ready: 0,
        attention: 0,
        broken: 0,
        awaiting: 0,
        draft: 0,
        stale: 0,
      },
      tabCounts: { all, mine: 0, reviewing: 0, favorites: 0 },
      mutedCount: 0,
      needsUpdatingCount: 0,
    },
  };
}

const twoGroups = ready(
  group("broken", [row(1, "broken"), row(2, "broken")]),
  group("quiet", [row(3, "quiet")]),
);

/** A host with a nav, a drawer, a shortcut list and its own primary action. */
function setup(first: TriageData = twoGroups, collapsed: GroupName[] = []) {
  const calls = {
    primary: vi.fn<(id: string) => void>(),
    favorite: vi.fn<(id: string) => void>(),
    mute: vi.fn<(id: string) => void>(),
    refresh: vi.fn(),
    toggleNav: vi.fn(),
  };
  let keyboard: TriageKeyboard | undefined;
  let update: (data: TriageData) => void = () => {};
  function Host() {
    const [data, setData] = useState(first);
    const [filters, setFilters] = useState<Filters>({
      tab: "all",
      sort: "attention",
      hideDrafts: false,
      search: "",
    });
    const [selectedIds, setSelectedIds] = useState<string[]>([]);
    const [doneId, setDoneId] = useState("");
    const [isChatOpen, setChatOpen] = useState(false);
    const [isHelpOpen, setHelpOpen] = useState(false);
    update = setData;
    const shared = {
      data,
      filters: { ...filters, stat: "all" as const },
      onFiltersChange: (change: Partial<Filters>) =>
        setFilters((current) => ({ ...current, ...change })),
      onRefresh: calls.refresh,
      collapsedGroups: collapsed,
    };
    keyboard = useTriageKeyboard({
      ...shared,
      onShowShortcuts: () => setHelpOpen(true),
      onToggleNav: calls.toggleNav,
      onToggleChat: () => setChatOpen((open) => !open),
      onCloseLayer: isChatOpen ? () => setChatOpen(false) : undefined,
    });
    return (
      <>
        <div ref={keyboard.ref}>
          <TriageView
            {...shared}
            now={now}
            org="tallgrass"
            product="Foreman"
            onStatClick={() => {}}
            onClearFilters={() => {}}
            onToggleGroup={() => {}}
            onShowMore={() => {}}
            selectedIds={selectedIds}
            onSelectionChange={setSelectedIds}
            onToggleFavorite={({ pr }) => calls.favorite(pr.id)}
            menuItems={(item) =>
              baseMenuItems(item, {
                onCopyLink: () => {},
                onToggleFavorite: () => {},
                onMute: ({ pr }) => calls.mute(pr.id),
                onHideRepo: () => {},
              })
            }
            renderActions={({ pr }) =>
              // Fix goes away once pressed, as it does when it has worked.
              doneId === pr.id ? (
                "Fix queued"
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      calls.primary(pr.id);
                      setDoneId(pr.id);
                    }}
                  >
                    Fix {pr.number}
                  </button>
                  <button type="button">Approve {pr.number}</button>
                </>
              )
            }
          />
        </div>
        {isChatOpen && <aside aria-label="Chat" />}
        {isHelpOpen && <ShortcutDialog onClose={() => setHelpOpen(false)} />}
      </>
    );
  }
  // As the app does.
  render(<Host />, { reactStrictMode: true });
  return {
    user: userEvent.setup(),
    calls,
    pinnedId: () => keyboard?.pinnedId(),
    refresh: (data: TriageData) => act(() => update(data)),
  };
}

const rowOf = (number: number) =>
  screen.getByRole("listitem", { name: new RegExp(`^Change ${number},`) });
const focusRow = (number: number) => act(() => rowOf(number).focus());
const search = () => screen.getByRole<HTMLInputElement>("searchbox");
const focused = () => document.activeElement;

describe("moving between rows", () => {
  it("moves across groups and stops at both ends", async () => {
    const { user } = setup();

    await user.keyboard("j");
    expect(focused()).toBe(rowOf(1));
    await user.keyboard("jj");
    expect(focused()).toBe(rowOf(3));
    await user.keyboard("j");
    expect(focused()).toBe(rowOf(3));
    await user.keyboard("kkk");
    expect(focused()).toBe(rowOf(1));
  });

  it("skips the rows of a collapsed group", async () => {
    const { user } = setup(twoGroups, ["broken"]);

    await user.keyboard("j");

    expect(focused()).toBe(rowOf(3));
  });

  it("makes the rows one tab stop, then the row's action without a key", async () => {
    const { user } = setup();
    await user.keyboard("jj");
    expect(focused()).toBe(rowOf(2));

    await user.tab();
    expect(focused()).toBe(screen.getByRole("button", { name: "Approve 2" }));
    await user.tab();
    // The next stop is the next group's heading, not another control or row.
    expect(focused()?.textContent).toMatch(/^Nothing for you/);
    await user.tab();
    expect(focused()).toBe(document.body);
    await user.tab({ shift: true });
    await user.tab({ shift: true });
    await user.tab({ shift: true });
    expect(focused()).toBe(rowOf(2));
  });

  it("moves to the neighbour when the focused row goes away", async () => {
    const { user, calls, refresh } = setup();
    calls.mute.mockImplementation(() =>
      refresh(
        ready(
          group("broken", [row(1, "broken")]),
          group("quiet", [row(3, "quiet")]),
        ),
      ),
    );
    focusRow(2);
    await user.keyboard(".");
    await user.click(
      screen.getByRole("menuitem", { name: "Mute until it changes" }),
    );

    expect(calls.mute).toHaveBeenCalledWith("pr-2");
    expect(focused()).toBe(rowOf(3));
  });

  it("moves to the row when its focused button goes away", async () => {
    const { user, calls } = setup();

    await user.click(screen.getByRole("button", { name: "Fix 2" }));

    expect(calls.primary.mock.calls).toEqual([["pr-2"]]);
    expect(focused()).toBe(rowOf(2));
  });

  it("moves to the last row when a refresh removes the focused last row", () => {
    const { refresh } = setup();
    focusRow(3);
    refresh(ready(group("broken", [row(1, "broken"), row(2, "broken")])));

    expect(focused()).toBe(rowOf(2));
  });

  it("does not take focus when a refresh removes a row nobody is on", () => {
    const { refresh } = setup();
    refresh(ready(group("quiet", [row(3, "quiet")])));

    expect(focused()).toBe(document.body);
  });
});

describe("row shortcuts", () => {
  it("act on the focused PR", async () => {
    const { user, calls } = setup();
    const opened: (string | null)[] = [];
    document.addEventListener(
      "click",
      ({ target }) => {
        if (target instanceof HTMLAnchorElement) opened.push(target.href);
      },
      { once: true },
    );
    focusRow(2);

    await user.keyboard("o");
    await user.keyboard("{Enter}fx");

    expect(opened).toEqual(["https://github.com/tallgrass/ledger-web/pull/2"]);
    expect(calls.primary.mock.calls).toEqual([["pr-2"]]);
    expect(calls.favorite.mock.calls).toEqual([["pr-2"]]);
    expect(
      screen.getByRole<HTMLInputElement>("checkbox", {
        name: "Select Change 2",
      }).checked,
    ).toBe(true);
    expect(focused()).toBe(rowOf(2));
  });

  it("do nothing while no row has focus", async () => {
    const { user, calls } = setup();

    await user.keyboard("{Enter}fx.");

    expect(calls.primary).not.toHaveBeenCalled();
    expect(calls.favorite).not.toHaveBeenCalled();
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("leave Enter on a control to that control", async () => {
    const { user, calls } = setup();
    act(() =>
      screen.getByRole("button", { name: "Favorite Change 2" }).focus(),
    );

    await user.keyboard("{Enter}");

    expect(calls.favorite.mock.calls).toEqual([["pr-2"]]);
    expect(calls.primary).not.toHaveBeenCalled();
  });

  it("act once while the key is held down", async () => {
    const { user, calls } = setup();
    focusRow(1);

    await user.keyboard("{f>5/}");

    expect(calls.favorite).toHaveBeenCalledTimes(1);
  });
});

describe("app shortcuts", () => {
  it("switch tabs, refresh, search and toggle the nav and chat", async () => {
    const { user, calls } = setup();
    const tabs = screen.getByRole("group", { name: "Show" });
    const isPressed = (name: RegExp) =>
      within(tabs).getByRole("button", { name }).getAttribute("aria-pressed");

    await user.keyboard("2");
    expect(isPressed(/^Mine/)).toBe("true");
    await user.keyboard("3");
    expect(isPressed(/^Reviewing/)).toBe("true");
    await user.keyboard("4");
    expect(isPressed(/^Favorites/)).toBe("true");
    await user.keyboard("1");
    expect(isPressed(/^All/)).toBe("true");

    await user.keyboard("r[[");
    expect(calls.refresh).toHaveBeenCalledTimes(1);
    expect(calls.toggleNav).toHaveBeenCalledTimes(1);

    await user.keyboard("c");
    expect(screen.getByRole("complementary", { name: "Chat" })).toBeTruthy();
    await user.keyboard("c");
    expect(screen.queryByRole("complementary", { name: "Chat" })).toBeNull();

    await user.keyboard("/");
    expect(focused()).toBe(search());
    expect(search().value).toBe("");
  });

  it("type as text in a field", async () => {
    const { user, calls } = setup();

    await user.type(search(), "jrf1.?");

    expect(search().value).toBe("jrf1.?");
    expect(focused()).toBe(search());
    expect(calls.refresh).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});

describe("Esc", () => {
  it("closes the menu, then the drawer, then clears the search", async () => {
    const { user } = setup();
    const chat = () => screen.queryByRole("complementary", { name: "Chat" });
    await user.type(search(), "ledger");
    focusRow(2);
    await user.keyboard("c.");
    expect(screen.getByRole("menu")).toBeTruthy();

    await user.keyboard("{Escape}");
    expect(screen.queryByRole("menu")).toBeNull();
    expect(focused()).toBe(
      screen.getByRole("button", { name: "More actions for Change 2" }),
    );
    expect(chat()).toBeTruthy();

    await user.keyboard("{Escape}");
    expect(chat()).toBeNull();
    expect(search().value).toBe("ledger");

    await user.keyboard("{Escape}");
    expect(search().value).toBe("");
  });

  it("closes the shortcut list, returns focus and keeps the search", async () => {
    const { user } = setup();
    await user.type(search(), "ledger");
    focusRow(2);

    await user.keyboard("?");
    expect(
      screen.getByRole("dialog", { name: "Keyboard shortcuts" }),
    ).toBeTruthy();
    await user.keyboard("j{Escape}");

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(focused()).toBe(rowOf(2));
    expect(search().value).toBe("ledger");
  });
});

describe("a refresh under focus", () => {
  // The list after the refresh: PR 9 took the old index of PR 2.
  const refreshed = ready(
    group("broken", [
      row(1, "broken"),
      row(9, "broken"),
      row(2, "broken", { updatedAt: "2026-12-13T16:47:00Z" }),
    ]),
    group("quiet", [row(3, "quiet")]),
  );

  it("keeps the open menu and the row's actions on the same PR", async () => {
    const { user, calls, pinnedId, refresh } = setup();
    focusRow(2);
    await user.keyboard(".");
    expect(pinnedId()).toBe("pr-2");

    refresh(refreshed);
    expect(pinnedId()).toBe("pr-2");
    await user.keyboard("{Escape}f");
    expect(calls.favorite.mock.calls).toEqual([["pr-2"]]);

    await user.click(screen.getByRole("button", { name: "Fix 2" }));
    expect(calls.primary.mock.calls).toEqual([["pr-2"]]);
  });

  it("moves on from the same PR, through the rows in their new order", async () => {
    const { user, refresh } = setup();
    focusRow(2);
    refresh(refreshed);
    expect(focused()).toBe(rowOf(2));

    await user.keyboard("k");

    expect(focused()).toBe(rowOf(9));
  });

  it("pins the row whose menu was opened with the mouse", async () => {
    const { user, calls, pinnedId, refresh } = setup();
    await user.click(
      screen.getByRole("button", { name: "More actions for Change 2" }),
    );
    refresh(refreshed);

    // Shortcuts are off under the menu, wherever focus is.
    await user.keyboard("j");
    expect(pinnedId()).toBe("pr-2");
    await user.click(
      screen.getByRole("menuitem", { name: "Mute until it changes" }),
    );
    expect(calls.mute.mock.calls).toEqual([["pr-2"]]);
  });

  it("pins nothing once focus leaves the rows", async () => {
    const { user, pinnedId } = setup();
    focusRow(2);
    expect(pinnedId()).toBe("pr-2");

    await user.click(search());

    expect(pinnedId()).toBeNull();
  });
});
