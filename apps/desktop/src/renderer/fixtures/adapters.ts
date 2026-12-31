import {
  type CiProvider,
  type IssueRef,
  type NormalizedPR,
  fixtureCheckRuns,
  fixtureIssueDetail,
  fixtureIssues,
  fixtureNow,
  fixturePRs,
  fixtureRefreshedPRs,
  fixtureWorkflowRuns,
  type TrackerProvider,
} from "@foreman-app/core";
import type { ActionRequest, TriageResult } from "../screens/TriageScreen";

export const DELAY_MS = 300;
const wait = () => new Promise((resolve) => setTimeout(resolve, DELAY_MS));

/**
 * What the next refresh brings, from `#/fixtures/<scenario>`. Anything else is
 * the main list, and `locked` is that list with cloud runs locked.
 */
const scenario = () => location.hash.split("/")[2];

const ready = (prs: readonly NormalizedPR[]): TriageResult => ({
  state: "ready",
  prs,
  updatedAt: fixtureNow.toISOString(),
});

export function loadTriage(): Promise<TriageResult> {
  switch (scenario()) {
    case "loading":
      return new Promise(() => {});
    case "empty":
      return Promise.resolve(ready([]));
    case "refreshed":
      return Promise.resolve(ready(fixtureRefreshedPRs));
    case "rateLimited":
      return Promise.resolve({
        state: "rateLimited",
        retryAt: new Date(fixtureNow.getTime() + 161_000).toISOString(),
      });
    case "disconnected":
      return Promise.resolve({ state: "disconnected" });
    case "failed":
      return Promise.reject(new Error("Fixture load failure"));
    default:
      return Promise.resolve(ready(fixturePRs));
  }
}

/** Every action works, except on a commit the fixture PR has moved past. */
export async function act({ pr, headSha }: ActionRequest) {
  await wait();
  return pr.headSha === headSha
    ? ({ ok: true } as const)
    : ({ ok: false, failure: { code: "headMoved" } } as const);
}

export const ci: CiProvider = {
  listChecks: () => Promise.resolve([...fixtureCheckRuns]),
  listRuns: () => Promise.resolve([...fixtureWorkflowRuns]),
  rerun: async () => {
    await wait();
    return { ok: true };
  },
};

/** Issues in memory. Only ledger-web has any, so the other repo is empty. */
export function createTracker() {
  let issues = fixtureIssues;
  const inRepo = ({ name }: IssueRef["repo"]) =>
    issues.filter(({ repo }) => repo.name === name);
  const tracker: TrackerProvider = {
    listIssues: ({ repo }) => {
      const items = inRepo(repo);
      return Promise.resolve({
        items,
        totalCount: items.length,
        nextCursor: null,
      });
    },
    getIssue: async ({ repo, number }) => {
      const issue = inRepo(repo).find((item) => item.number === number);
      if (!issue) throw new Error("No such fixture issue");
      return Promise.resolve(fixtureIssueDetail(issue));
    },
    comment: async () => {
      await wait();
    },
  };
  const implement = async ({ number }: IssueRef) => {
    await wait();
    issues = issues.map((issue) =>
      issue.number === number
        ? {
            ...issue,
            latestRun: {
              id: `run-${number}-next`,
              where: "local",
              state: "queued",
              position: 2,
              pullRequestUrl: null,
            },
          }
        : issue,
    );
    return { ok: true } as const;
  };
  return { tracker, implement };
}
