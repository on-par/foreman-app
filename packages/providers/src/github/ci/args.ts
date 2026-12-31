import type { PrRef, RunRef } from "@foreman-app/core";

// `isRequired` depends on the PR's base branch, so it needs the PR number.
const checksQuery = `
query($owner: String!, $name: String!, $number: Int!, $endCursor: String) {
  repository(owner: $owner, name: $name) {
    pullRequest(number: $number) {
      statusCheckRollup {
        contexts(first: 100, after: $endCursor) {
          pageInfo { hasNextPage endCursor }
          nodes {
            __typename
            ... on CheckRun {
              id name status conclusion detailsUrl
              isRequired(pullRequestNumber: $number)
              checkSuite { workflowRun { databaseId event workflow { name } } }
            }
            ... on StatusContext {
              id context state targetUrl
              isRequired(pullRequestNumber: $number)
            }
          }
        }
      }
    }
  }
}`;

const slug = ({ owner, name }: PrRef["repo"]) => `${owner}/${name}`;

/** Arguments for `gh`. Prints every page as one JSON array for `toCheckRuns`. */
export const listChecksArgs = ({ repo, number }: PrRef): string[] => [
  "api",
  "graphql",
  "--paginate",
  "--slurp",
  "-f",
  `query=${checksQuery}`,
  "-f",
  `owner=${repo.owner}`,
  "-f",
  `name=${repo.name}`,
  "-F",
  `number=${number}`,
];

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
