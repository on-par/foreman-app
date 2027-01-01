import type {
  GroupName,
  RunInfo,
  SortName,
  StatName,
  Stats,
  TabName,
} from "@foreman-app/core";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** "6m", "3h" or "34d". Anything under a minute is "1m". */
export function duration(ms: number): string {
  if (ms >= DAY) return `${Math.floor(ms / DAY)}d`;
  if (ms >= HOUR) return `${Math.floor(ms / HOUR)}h`;
  return `${Math.max(1, Math.floor(ms / MINUTE))}m`;
}

function countdown(ms: number): string {
  const seconds = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

const ordinalRules = new Intl.PluralRules("en", { type: "ordinal" });
const ordinalSuffix: Partial<Record<Intl.LDMLPluralRule, string>> = {
  one: "st",
  two: "nd",
  few: "rd",
};
const ordinal = (n: number) =>
  `${n}${ordinalSuffix[ordinalRules.select(n)] ?? "th"}`;

const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);

const tabs: Record<TabName, string> = {
  all: "All",
  mine: "Mine",
  reviewing: "Reviewing",
  favorites: "Favorites",
};
const sorts: Record<SortName, string> = {
  attention: "needs my attention",
  oldest: "oldest",
  repo: "repo",
  number: "number",
};
const stats: Record<StatName, string> = {
  all: "All open",
  ready: "Ready to merge",
  attention: "Needs attention",
  awaiting: "Awaiting review",
  draft: "Draft",
  stale: "Stale 30d+",
};
const groups: Record<GroupName, string> = {
  broken: "Broken",
  attention: "Needs your attention",
  quiet: "Nothing for you right now",
};

export const strings = {
  triage: "Pull request triage",
  filters: {
    tabs,
    sorts,
    sort: (name: SortName) => `Sort: ${sorts[name]}`,
    view: "Show",
    anyAccess: "Any access",
    hideDrafts: "Hide drafts",
    needsUpdating: (n: number) =>
      `${n} ${plural(n, "needs updating", "need updating")}`,
    autoUpdate: "Auto update my PRs",
    draftReviews: "Draft reviews for me",
    search: "Filter by title, repo, author, branch…",
    refresh: "Refresh",
  },
  summary: {
    heading: "Open PRs",
    stats,
    /** Text with the counts kept apart, so the counts can be emphasized. */
    sentence: ({ all, ready, attention, stale }: Stats) =>
      all === 0
        ? ["You have ", 0, " open pull requests."]
        : [
            "You have ",
            all,
            ` open ${plural(all, "pull request", "pull requests")}. `,
            ready,
            ` ${plural(ready, "is", "are")} ready to merge, `,
            attention,
            ` ${plural(attention, "needs", "need")} your attention, and `,
            stale,
            ` ${plural(stale, "has", "have")} had no activity in 30 days or more.`,
          ],
    updated: (at: string, now: Date, org: string) =>
      `Updated ${duration(now.getTime() - Date.parse(at))} ago · ${org} on GitHub`,
    refreshing: (updated: string) => `${updated} · Refreshing…`,
    loading: "Loading from GitHub",
  },
  groups,
  columns: {
    pullRequest: "Pull request",
    role: "Role",
    reviewers: "Reviewers",
    status: "Status",
    updated: "Updated",
    actions: "Actions",
  },
  showMore: (n: number) => `Show ${n} more`,
  selectAll: "Select all",
  select: (title: string) => `Select ${title}`,
  row: {
    author: "Author",
    reviewer: "Reviewer",
    everyone: "Everyone",
    collaborator: "Repo collaborator",
    favoriteRepo: "Favorite repo",
    draft: "Draft",
    by: (author: string) => `by ${author}`,
    noReviewers: "None yet",
    bot: "Bot",
    comments: (n: number) => `${n} ${plural(n, "comment", "comments")}`,
    ago: (ms: number) => `${duration(ms)} ago`,
  },
  chips: {
    checksFailing: "checks failing",
    optionalChecksFailing: "optional checks failing",
    mergeConflict: "merge conflict",
    behind: (count: number | null, base: string) =>
      count === null ? `behind ${base}` : `${count} behind ${base}`,
    reviewRequested: "Review requested",
    newCommits: "new commits since your review",
    changesRequested: "changes requested",
    unresolvedThreads: "unresolved threads",
    readyToMerge: "ready to merge",
    stale: "no update in 30 days",
  },
  status: {
    broken: "Broken",
    needsYou: "Needs you",
    ready: "Ready",
    waiting: "Waiting",
    draft: "Draft",
  },
  run: (run: RunInfo, now: Date): string => {
    switch (run.state) {
      case "queued":
        return `Queued, ${ordinal(run.position)} in line`;
      case "running":
        return `Building ${duration(now.getTime() - Date.parse(run.startedAt))}`;
      case "blocked":
        return "Blocked";
      case "failed":
        return "Run failed";
      case "succeeded":
        return "PR updated";
      case "cancelled":
        return "Run cancelled";
      case "interrupted":
        return "Run interrupted";
    }
  },
  menu: {
    trigger: (title: string) => `More actions for ${title}`,
    open: "Open on GitHub",
    copyLink: "Copy link",
    favorite: "Favorite",
    unfavorite: "Unfavorite",
    mute: "Mute until it changes",
    hideRepo: "Hide this repo",
  },
  states: {
    empty: "Nothing open",
    emptyBody: (org: string) =>
      `Every pull request in ${org} is merged or closed.`,
    emptyMuted: (n: number) =>
      `${n} muted ${plural(n, "pull request comes", "pull requests come")} back when ${plural(n, "it changes", "they change")}.`,
    newIssue: "New issue",
    noMatches: "No pull requests match.",
    clearFilters: "Clear filters",
    rateLimited: "GitHub is limiting requests.",
    rateLimitedBody: (ageMs: number, retryMs: number) =>
      `Showing the list from ${duration(ageMs)} ago. Trying again in ${countdown(retryMs)}.`,
    disconnected: "GitHub is disconnected.",
    disconnectedBody: (product: string) =>
      `${product} can no longer reach your GitHub account.`,
    reconnect: "Reconnect GitHub",
    failed: "Something went wrong.",
    failedBody: "Your pull requests could not be loaded.",
    tryAgain: "Try again",
    returns: "Your list comes back as soon as GitHub is connected.",
  },
};
