import { describe, expect, it } from "vitest";
import type { NormalizedPR } from "../model";
import {
  fixtureNow,
  fixturePRs,
  fixtureUiState,
  fixtureViewer,
  makePR,
} from "./fixtures";
import { toggleStat } from "./stats";
import { buildTriage, type TriageUiState } from "./view-model";

const build = (
  ui: Partial<TriageUiState> = {},
  prs: readonly NormalizedPR[] = fixturePRs,
) => buildTriage(prs, fixtureViewer, { ...fixtureUiState, ...ui }, fixtureNow);

/** Group name to the PR numbers in it, in order, including hidden rows. */
const numbers = (ui?: Partial<TriageUiState>, prs?: readonly NormalizedPR[]) =>
  Object.fromEntries(
    build(ui, prs).groups.map(({ name, rows }) => [
      name,
      rows.map(({ pr }) => pr.number),
    ]),
  );
const listed = (ui?: Partial<TriageUiState>) =>
  Object.values(numbers(ui))
    .flat()
    .sort((a, b) => a - b);

const mine = { login: fixtureViewer.login, isBot: false };

describe("the main triage screen", () => {
  it("counts what the summary, stat cards and tabs show", () => {
    expect(build()).toMatchObject({
      stats: {
        all: 13,
        ready: 2,
        attention: 5,
        broken: 2,
        awaiting: 6,
        draft: 3,
        stale: 2,
      },
      tabCounts: { all: 13, mine: 6, reviewing: 4, favorites: 3 },
      needsUpdatingCount: 1,
      mutedCount: 0,
    });
  });

  it("puts every PR in exactly one group", () => {
    expect(numbers()).toEqual({
      broken: [214, 209],
      attention: [231, 87, 226],
      quiet: [229, 91, 93, 222, 41, 218, 36, 68],
    });
  });

  it("gives each row the reason, role and favorite of its PR", () => {
    const rows = build().groups.flatMap((group) => group.rows);
    const row = (number: number) => rows.find(({ pr }) => pr.number === number);
    expect(row(214)).toMatchObject({
      reason: "checksFailing",
      role: "author",
      isFavorite: true,
    });
    expect(row(87)).toMatchObject({
      reason: "newCommits",
      role: "reviewer",
      isFavorite: false,
    });
    expect(row(36)).toMatchObject({ reason: "notRequested", role: "none" });
  });
});

describe("groups", () => {
  it("shows 5 rows and counts the rest", () => {
    const quiet = build().groups.find(({ name }) => name === "quiet");
    expect(quiet?.visibleRows.map(({ pr }) => pr.number)).toEqual([
      229, 91, 93, 222, 41,
    ]);
    expect(quiet?.hiddenCount).toBe(3);
  });

  it("shows every row of an expanded group only", () => {
    const prs = Array.from({ length: 12 }, (_, i) =>
      makePR({ number: i + 1, reviewRequestedFromViewer: i < 6 }),
    );
    const { groups } = build({ expandedGroups: ["quiet"] }, prs);
    expect(
      groups.map((group) => [
        group.name,
        group.visibleRows.length,
        group.hiddenCount,
      ]),
    ).toEqual([
      ["attention", 5, 1],
      ["quiet", 6, 0],
    ]);
  });

  it("has nothing to show more of at exactly 5 rows", () => {
    const prs = [1, 2, 3, 4, 5].map((number) => makePR({ number }));
    expect(build({}, prs).groups[0]?.hiddenCount).toBe(0);
  });

  it("is empty when there are no PRs", () => {
    expect(build({}, []).groups).toEqual([]);
  });
});

describe("tabs", () => {
  it.each([
    ["mine", [68, 91, 209, 214, 226, 229]],
    ["reviewing", [87, 218, 222, 231]],
    ["favorites", [93, 209, 214]],
  ] as const)("%s lists only its own PRs", (tab, expected) => {
    expect(listed({ tab })).toEqual(expected);
  });

  it("hides groups the tab leaves empty", () => {
    expect(Object.keys(numbers({ tab: "reviewing" }))).toEqual([
      "attention",
      "quiet",
    ]);
  });

  it("keeps the viewer's own PR out of Reviewing", () => {
    const pr = makePR({
      number: 1,
      author: mine,
      reviewRequestedFromViewer: true,
    });
    expect(build({}, [pr]).tabCounts).toMatchObject({ mine: 1, reviewing: 0 });
  });

  it("does not change the counts when switching tab", () => {
    const { stats, tabCounts } = build();
    expect(build({ tab: "favorites" })).toMatchObject({ stats, tabCounts });
  });
});

describe("sort", () => {
  it("puts the most urgent reason first, then the latest update", () => {
    const at = (hour: number) => `2026-12-13T0${hour}:00:00Z`;
    const prs = [
      makePR({
        number: 1,
        author: mine,
        unresolvedThreads: 1,
        updatedAt: at(9),
      }),
      makePR({ number: 2, reviewRequestedFromViewer: true, updatedAt: at(1) }),
      makePR({ number: 3, reviewRequestedFromViewer: true, updatedAt: at(2) }),
    ];
    expect(numbers({ sort: "attention" }, prs)).toEqual({
      attention: [3, 2, 1],
    });
  });

  it.each([
    [
      "oldest",
      {
        broken: [209, 214],
        attention: [226, 87, 231],
        quiet: [68, 36, 218, 41, 222, 93, 91, 229],
      },
    ],
    [
      "repo",
      {
        broken: [209, 214],
        attention: [87, 226, 231],
        quiet: [36, 41, 68, 91, 93, 218, 222, 229],
      },
    ],
    [
      "number",
      {
        broken: [209, 214],
        attention: [87, 226, 231],
        quiet: [36, 41, 68, 91, 93, 218, 222, 229],
      },
    ],
  ] as const)("%s orders rows inside each group", (sort, expected) => {
    expect(numbers({ sort })).toEqual(expected);
  });

  it("tells repo order from number order", () => {
    const prs = [
      makePR({ number: 1, repo: { owner: "tallgrass", name: "ledger-web" } }),
      makePR({ number: 2, repo: { owner: "tallgrass", name: "field-docs" } }),
    ];
    expect(numbers({ sort: "repo" }, prs)).toEqual({ quiet: [2, 1] });
    expect(numbers({ sort: "number" }, prs)).toEqual({ quiet: [1, 2] });
  });

  it.each(["attention", "oldest", "number"] as const)(
    "%s breaks ties the same way whatever order the PRs arrive in",
    (sort) => {
      const prs = ["ledger-web", "field-docs", "ledger-api"].map((name) =>
        makePR({ number: 7, repo: { owner: "tallgrass", name } }),
      );
      const ids = (list: NormalizedPR[]) =>
        build({ sort }, list).groups[0]?.rows.map(({ pr }) => pr.repo.name);
      expect(ids(prs)).toEqual(["field-docs", "ledger-api", "ledger-web"]);
      expect(ids(prs.toReversed())).toEqual(ids(prs));
    },
  );
});

describe("hide drafts", () => {
  it("removes drafts from the list and tabs but not from the Draft stat", () => {
    const { stats, tabCounts } = build({ hideDrafts: true });
    expect(listed({ hideDrafts: true })).toEqual([
      36, 87, 93, 209, 214, 218, 222, 226, 229, 231,
    ]);
    expect(tabCounts).toMatchObject({ all: 10, mine: 4 });
    expect(stats).toMatchObject({ all: 13, draft: 3, stale: 2 });
  });

  it("leaves nothing to list under the Draft stat", () => {
    expect(listed({ hideDrafts: true, stat: "draft" })).toEqual([]);
  });
});

describe("stat filter", () => {
  it.each([
    ["ready", [93, 226]],
    ["attention", [87, 209, 214, 226, 231]],
    ["awaiting", [87, 209, 214, 222, 229, 231]],
    ["draft", [41, 68, 91]],
    ["stale", [36, 68]],
  ] as const)("%s lists the PRs its card counts", (stat, expected) => {
    expect(listed({ stat })).toEqual(expected);
    expect(build().stats[stat]).toBe(expected.length);
  });

  it("filters on top of the tab", () => {
    expect(listed({ tab: "mine", stat: "draft" })).toEqual([68, 91]);
  });

  it("moves the tab counts but not the stat cards", () => {
    const { stats, tabCounts } = build({ stat: "ready" });
    expect(tabCounts).toEqual({ all: 2, mine: 1, reviewing: 0, favorites: 1 });
    expect(stats).toEqual(build().stats);
  });

  it("does not call an unknown merge state or a draft ready", () => {
    const approved = {
      reviewDecision: "approved",
      mergeState: "clean",
    } as const;
    const prs = [
      makePR({ number: 1, ...approved }),
      makePR({ number: 2, ...approved, mergeState: "unknown" }),
      makePR({ number: 3, ...approved, mergeState: "conflict" }),
      makePR({ number: 4, ...approved, isDraft: true }),
      makePR({ number: 5, ...approved, requiredChecks: "failing" }),
    ];
    expect(numbers({ stat: "ready" }, prs)).toEqual({ quiet: [1] });
  });

  it("counts a PR as awaiting review when the repo requires none", () => {
    expect(
      build({}, [makePR({ number: 1, reviewDecision: "none" })]).stats.awaiting,
    ).toBe(1);
  });

  it("clears when the selected card is selected again", () => {
    expect(toggleStat("all", "draft")).toBe("draft");
    expect(toggleStat("draft", "stale")).toBe("stale");
    expect(toggleStat("stale", "stale")).toBe("all");
  });
});

describe("search", () => {
  it.each([
    ["title", "AUDIT log", [226]],
    ["repo", "tallgrass/field", [36, 41]],
    ["author", "ana-dev", [36, 93]],
    ["branch", "tolu/paging", [87]],
    ["surrounding spaces", "  audit ", [226]],
    ["blank text", "   ", listed()],
    ["no match", "nothing like this", []],
  ])("matches by %s", (_, search, expected) => {
    expect(listed({ search })).toEqual(expected);
  });

  it("moves the tab counts but not the stat cards", () => {
    const { stats, tabCounts } = build({ search: "ledger-api" });
    expect(tabCounts).toEqual({ all: 4, mine: 2, reviewing: 1, favorites: 1 });
    expect(stats).toEqual(build().stats);
  });

  it("combines with the tab, stat filter and hide drafts", () => {
    const ui = { tab: "mine", search: "ledger-api" } as const;
    expect(listed(ui)).toEqual([68, 91]);
    expect(listed({ ...ui, stat: "stale" })).toEqual([68]);
    expect(listed({ ...ui, stat: "stale", hideDrafts: true })).toEqual([]);
  });
});

describe("mute", () => {
  const pr = makePR({
    number: 214,
    author: mine,
    requiredChecks: "failing",
    mergeState: "behind",
  });
  const mutes = { [pr.id]: pr.updatedAt };

  it("hides the PR everywhere and counts it", () => {
    expect(build({ mutes }, [pr, makePR({ number: 2 })])).toMatchObject({
      groups: [{ name: "quiet" }],
      stats: { all: 1, broken: 0, attention: 0 },
      tabCounts: { all: 1, mine: 0 },
      mutedCount: 1,
      needsUpdatingCount: 0,
    });
  });

  it("lifts when the PR changes", () => {
    const changed = { ...pr, updatedAt: "2026-12-13T16:47:00Z" };
    expect(numbers({ mutes }, [changed])).toEqual({ broken: [214] });
    expect(build({ mutes }, [changed]).mutedCount).toBe(0);
  });

  it("counts only mutes whose PR is still in the list", () => {
    expect(build({ mutes }, []).mutedCount).toBe(0);
  });
});

it("counts only the viewer's own PRs as needing an update", () => {
  const prs = [
    makePR({ number: 1, author: mine, mergeState: "behind" }),
    makePR({ number: 2, mergeState: "behind" }),
    makePR({ number: 3, author: mine, mergeState: "clean" }),
  ];
  expect(build({}, prs).needsUpdatingCount).toBe(1);
});
