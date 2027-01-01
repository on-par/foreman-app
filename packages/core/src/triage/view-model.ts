import type { NormalizedPR, Viewer } from "../model";
import {
  classify,
  type GroupName,
  type Reason,
  viewerReview,
} from "./classify";
import { type TriageGroup, type TriageRow, toGroups } from "./groups";
import { countStats, matchesStat, type StatName, type Stats } from "./stats";

export type TabName = "all" | "mine" | "reviewing" | "favorites";
export type SortName = "attention" | "oldest" | "repo" | "number";

export interface TriageUiState {
  tab: TabName;
  stat: StatName;
  sort: SortName;
  hideDrafts: boolean;
  search: string;
  /** PR ids. */
  favorites: readonly string[];
  /** PR id to the `updatedAt` it had when it was muted. */
  mutes: Readonly<Record<string, string>>;
  /** Groups that show all their rows, not only the first ones. */
  expandedGroups: readonly GroupName[];
  /** Groups that show only their heading. */
  collapsedGroups: readonly GroupName[];
}

export interface TriageViewModel {
  groups: readonly TriageGroup[];
  /** Counts every PR that is not muted, whatever the tab and filters. */
  stats: Stats;
  /** How many PRs each tab lists with the current filters. */
  tabCounts: Record<TabName, number>;
  mutedCount: number;
  /** The viewer's PRs that are behind their base branch. */
  needsUpdatingCount: number;
}

export const defaultTriageUiState: TriageUiState = {
  tab: "all",
  stat: "all",
  sort: "attention",
  hideDrafts: false,
  search: "",
  favorites: [],
  mutes: {},
  expandedGroups: [],
  collapsedGroups: [],
};

/** Most urgent first. A record, so a new reason cannot be left out. */
const URGENCY: Record<Reason, number> = {
  checksFailing: 0,
  mergeConflict: 1,
  runFailed: 2,
  runBlocked: 3,
  reviewRequested: 4,
  newCommits: 5,
  changesRequested: 6,
  unresolvedThreads: 7,
  readyToMerge: 8,
  stale: 9,
  // Nothing in the quiet group is more urgent than the rest of it.
  ownDraft: 10,
  waitingOnReviewers: 10,
  waitingOnChecks: 10,
  reviewed: 10,
  notRequested: 10,
};

const updated = ({ pr }: TriageRow) => Date.parse(pr.updatedAt);
const repoName = ({ pr }: TriageRow) => `${pr.repo.owner}/${pr.repo.name}`;

const byRepo = (a: TriageRow, b: TriageRow) =>
  repoName(a).localeCompare(repoName(b)) || a.pr.number - b.pr.number;

const COMPARE: Record<SortName, (a: TriageRow, b: TriageRow) => number> = {
  attention: (a, b) =>
    URGENCY[a.reason] - URGENCY[b.reason] || updated(b) - updated(a),
  oldest: (a, b) => updated(a) - updated(b),
  repo: byRepo,
  number: (a, b) => a.pr.number - b.pr.number,
};

export function buildTriage(
  prs: readonly NormalizedPR[],
  viewer: Viewer,
  ui: TriageUiState,
  now: Date,
): TriageViewModel {
  const unmuted = prs.filter((pr) => ui.mutes[pr.id] !== pr.updatedAt);
  const filtered = unmuted
    .filter(
      (pr) =>
        !(ui.hideDrafts && pr.isDraft) &&
        matchesStat(ui.stat, pr, viewer, now) &&
        matchesSearch(pr, ui.search),
    )
    .map((pr) => toRow(pr, viewer, ui, now));

  const rows = filtered
    .filter((row) => isInTab(ui.tab, row))
    // Ties fall back to repo and number, so a refresh never shuffles them.
    .sort((a, b) => COMPARE[ui.sort](a, b) || byRepo(a, b));
  const countTab = (tab: TabName) =>
    filtered.filter((row) => isInTab(tab, row)).length;

  return {
    groups: toGroups(
      (name) => rows.filter(({ group }) => group === name),
      (name) => ui.expandedGroups.includes(name),
    ),
    stats: countStats(unmuted, viewer, now),
    tabCounts: {
      all: countTab("all"),
      mine: countTab("mine"),
      reviewing: countTab("reviewing"),
      favorites: countTab("favorites"),
    },
    mutedCount: prs.length - unmuted.length,
    needsUpdatingCount: unmuted.filter(
      (pr) => pr.author.login === viewer.login && pr.mergeState === "behind",
    ).length,
  };
}

function toRow(
  pr: NormalizedPR,
  viewer: Viewer,
  ui: TriageUiState,
  now: Date,
): TriageRow {
  return {
    ...classify(pr, viewer, now),
    pr,
    role: roleOf(pr, viewer),
    isFavorite: ui.favorites.includes(pr.id),
  };
}

function roleOf(pr: NormalizedPR, viewer: Viewer): TriageRow["role"] {
  if (pr.author.login === viewer.login) return "author";
  return pr.reviewRequestedFromViewer || viewerReview(pr, viewer)
    ? "reviewer"
    : "none";
}

function isInTab(tab: TabName, row: TriageRow): boolean {
  switch (tab) {
    case "all":
      return true;
    case "mine":
      return row.role === "author";
    case "reviewing":
      return row.role === "reviewer";
    case "favorites":
      return row.isFavorite;
  }
}

function matchesSearch(pr: NormalizedPR, search: string): boolean {
  const text = search.trim().toLowerCase();
  return [
    pr.title,
    `${pr.repo.owner}/${pr.repo.name}`,
    pr.author.login,
    pr.headBranch,
  ].some((field) => field.toLowerCase().includes(text));
}
