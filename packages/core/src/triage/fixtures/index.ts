import type { NormalizedPR, Review, Reviewer, Viewer } from "../../model";
import { defaultTriageUiState, type TriageUiState } from "../view-model";

export const fixtureNow = new Date("2026-12-13T16:48:00Z");
export const fixtureViewer: Viewer = { login: "mrivera-dev" };

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const ago = (ms: number) => new Date(fixtureNow.getTime() - ms).toISOString();

const person = (login: string) => ({ login, isBot: false });
const bot = { login: "code-quality-bot", isBot: true };
const asked = (login: string): Reviewer => ({ ...person(login), review: null });
const reviewed = (
  login: string,
  verdict: Review["verdict"],
  commitSha: string,
): Reviewer => ({ ...person(login), review: { verdict, commitSha } });

/** A quiet PR by someone else, unless the overrides say otherwise. */
export function makePR(
  overrides: Partial<NormalizedPR> & Pick<NormalizedPR, "number">,
): NormalizedPR {
  const repo = overrides.repo ?? { owner: "tallgrass", name: "ledger-web" };
  const path = `${repo.owner}/${repo.name}`;
  return {
    id: `${path}#${overrides.number}`,
    repo,
    title: `Change ${overrides.number}`,
    url: `https://github.com/${path}/pull/${overrides.number}`,
    author: person("jkim-dev"),
    isDraft: false,
    headBranch: `change-${overrides.number}`,
    baseBranch: "main",
    headSha: `head-${overrides.number}`,
    additions: 10,
    deletions: 2,
    commentCount: 0,
    unresolvedThreads: 0,
    reviewDecision: "reviewRequired",
    reviewers: [],
    reviewRequestedFromViewer: false,
    requiredChecks: "passing",
    optionalChecks: "none",
    mergeState: "blocked",
    behindBy: null,
    updatedAt: ago(HOUR),
    latestRun: null,
    ...overrides,
  };
}

const mine = person(fixtureViewer.login);
const api = { owner: "tallgrass", name: "ledger-api" };
const docs = { owner: "tallgrass", name: "field-docs" };

/** The PRs behind the main triage screen. */
export const fixturePRs: readonly NormalizedPR[] = [
  makePR({
    number: 214,
    title: "Fix rounding in report totals",
    author: mine,
    headBranch: "mr/fix-rounding",
    additions: 64,
    deletions: 12,
    reviewers: [asked("jkim-dev")],
    requiredChecks: "failing",
    mergeState: "behind",
    behindBy: 1,
    updatedAt: ago(12 * MINUTE),
  }),
  makePR({
    number: 209,
    title: "Empty state for the reports tab",
    author: mine,
    headBranch: "mr/reports-empty",
    additions: 41,
    deletions: 3,
    commentCount: 2,
    reviewers: [asked("tolu-dev"), { ...bot, review: null }],
    mergeState: "conflict",
    updatedAt: ago(HOUR),
    latestRun: {
      id: "run-209",
      where: "local",
      state: "running",
      startedAt: ago(6 * MINUTE),
    },
  }),
  makePR({
    number: 231,
    title: "Send a digest when an export finishes",
    headBranch: "jkim/export-digest",
    additions: 188,
    deletions: 9,
    commentCount: 1,
    reviewers: [asked(fixtureViewer.login)],
    reviewRequestedFromViewer: true,
    updatedAt: ago(3 * HOUR),
  }),
  makePR({
    number: 87,
    repo: api,
    title: "Page through long account lists",
    author: person("tolu-dev"),
    headBranch: "tolu/paging",
    additions: 120,
    deletions: 34,
    commentCount: 4,
    reviewers: [reviewed(fixtureViewer.login, "commented", "older-87")],
    optionalChecks: "failing",
    updatedAt: ago(4 * HOUR),
  }),
  makePR({
    number: 226,
    title: "Add an audit log to exports",
    author: mine,
    headBranch: "mr/audit-log",
    additions: 212,
    deletions: 30,
    commentCount: 1,
    reviewDecision: "approved",
    reviewers: [reviewed("tolu-dev", "approved", "head-226")],
    mergeState: "clean",
    updatedAt: ago(5 * HOUR),
  }),
  makePR({
    number: 229,
    title: "Sort saved views by name",
    author: mine,
    headBranch: "mr/sort-views",
    additions: 18,
    deletions: 6,
    reviewers: [asked("ana-dev")],
    updatedAt: ago(7 * HOUR),
  }),
  makePR({
    number: 91,
    repo: api,
    title: "Try streaming exports",
    author: mine,
    isDraft: true,
    headBranch: "mr/stream-exports",
    additions: 340,
    deletions: 75,
    requiredChecks: "failing",
    updatedAt: ago(9 * HOUR),
  }),
  makePR({
    number: 93,
    repo: api,
    title: "Cache the region table",
    author: person("ana-dev"),
    headBranch: "ana/region-cache",
    additions: 52,
    deletions: 8,
    reviewDecision: "approved",
    reviewers: [reviewed("jkim-dev", "approved", "head-93")],
    mergeState: "clean",
    updatedAt: ago(20 * HOUR),
  }),
  makePR({
    number: 222,
    title: "Keyboard focus on the date picker",
    author: person("tolu-dev"),
    headBranch: "tolu/date-focus",
    additions: 27,
    deletions: 11,
    commentCount: 1,
    reviewers: [
      reviewed(fixtureViewer.login, "commented", "head-222"),
      asked("ana-dev"),
    ],
    updatedAt: ago(DAY),
  }),
  makePR({
    number: 41,
    repo: docs,
    title: "Fix broken links in the setup guide",
    author: bot,
    isDraft: true,
    headBranch: "bot/fix-links",
    additions: 9,
    deletions: 9,
    updatedAt: ago(2 * DAY),
  }),
  makePR({
    number: 218,
    title: "Translate export emails",
    headBranch: "jkim/translate-emails",
    additions: 96,
    deletions: 14,
    commentCount: 3,
    unresolvedThreads: 2,
    reviewDecision: "changesRequested",
    reviewers: [
      reviewed(fixtureViewer.login, "changesRequested", "head-218"),
      { ...bot, review: { verdict: "commented", commitSha: "head-218" } },
    ],
    updatedAt: ago(3 * DAY),
  }),
  makePR({
    number: 36,
    repo: docs,
    title: "Rewrite the import walkthrough",
    author: person("ana-dev"),
    headBranch: "ana/import-guide",
    additions: 71,
    deletions: 40,
    commentCount: 2,
    unresolvedThreads: 1,
    reviewDecision: "changesRequested",
    reviewers: [reviewed("tolu-dev", "changesRequested", "head-36")],
    updatedAt: ago(34 * DAY),
  }),
  makePR({
    number: 68,
    repo: api,
    title: "Sketch a plugin loader",
    author: mine,
    isDraft: true,
    headBranch: "mr/plugin-loader",
    additions: 402,
    deletions: 0,
    updatedAt: ago(41 * DAY),
  }),
];

/**
 * The next refresh: one PR more in Needs your attention, and #226 has a new
 * comment, so without a pin #226 moves from third to last in its group.
 */
export const fixtureRefreshedPRs: readonly NormalizedPR[] = [
  ...fixturePRs.map((pr) =>
    pr.number === 226 ? { ...pr, commentCount: 2, updatedAt: ago(0) } : pr,
  ),
  makePR({
    number: 240,
    title: "Round exported amounts",
    headBranch: "jkim/round-exports",
    reviewers: [asked(fixtureViewer.login)],
    reviewRequestedFromViewer: true,
    updatedAt: ago(MINUTE),
  }),
];

export const fixtureUiState: TriageUiState = {
  ...defaultTriageUiState,
  favorites: [
    "tallgrass/ledger-web#214",
    "tallgrass/ledger-web#209",
    "tallgrass/ledger-api#93",
  ],
};
