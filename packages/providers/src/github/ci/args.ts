import type { PrRef, RunRef } from "@foreman-app/core";

/**
 * The checks of a PR's head commit, for `readChecks`. `isRequired` depends on
 * the PR's base branch, so `pr` names the PR in it.
 */
export const checksSelection = (pr: string, after = ""): string => `
  statusCheckRollup {
    contexts(first: 100${after}) {
      pageInfo { hasNextPage endCursor }
      nodes {
        __typename
        ... on CheckRun {
          id name status conclusion detailsUrl
          isRequired(${pr})
          checkSuite { workflowRun { databaseId event workflow { name } } }
        }
        ... on StatusContext {
          id context state targetUrl
          isRequired(${pr})
        }
      }
    }
  }`;

const slug = ({ owner, name }: PrRef["repo"]) => `${owner}/${name}`;

/** Arguments for `gh`. Prints the JSON for `toWorkflowRuns`. */
export const listRunsArgs = ({ repo, headSha }: PrRef): string[] => [
  "run",
  "list",
  "--repo",
  slug(repo),
  "--commit",
  headSha,
  "--limit",
  "100",
  "--json",
  "databaseId,workflowName,status,conclusion,url",
];

/** Arguments for `gh`. Runs only the failed jobs again. */
export const rerunArgs = ({ repo, runId }: RunRef): string[] => [
  "run",
  "rerun",
  runId,
  "--repo",
  slug(repo),
  "--failed",
];
