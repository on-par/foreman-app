import type { GitHubPull } from "../normalise";

/** Shaped like real `gh api graphql` answers, with every value made up. */
export const githubPull = {
  id: "PR_214",
  number: 214,
  title: "Round totals before export",
  url: "https://github.com/tallgrass/ledger-web/pull/214",
  isDraft: false,
  updatedAt: "2026-12-13T14:48:00Z",
  author: { __typename: "User", login: "tolu-dev" },
  repository: { name: "ledger-web", owner: { login: "tallgrass" } },
  headRefName: "round-totals",
  baseRefName: "main",
  headRefOid: "2222222bbbb",
  additions: 40,
  deletions: 7,
  totalCommentsCount: 3,
  mergeable: "MERGEABLE",
  mergeStateStatus: "BLOCKED",
  reviewDecision: "REVIEW_REQUIRED",
  reviewThreads: { nodes: [{ isResolved: true }, { isResolved: false }] },
  reviewRequests: {
    nodes: [
      { requestedReviewer: { __typename: "User", login: "mira-dev" } },
      { requestedReviewer: { __typename: "Team" } },
    ],
  },
  latestReviews: {
    nodes: [
      {
        state: "APPROVED",
        commit: { oid: "1111111aaaa" },
        author: { __typename: "User", login: "mira-dev" },
      },
      {
        state: "CHANGES_REQUESTED",
        commit: { oid: "2222222bbbb" },
        author: { __typename: "Bot", login: "code-quality-bot" },
      },
      {
        state: "COMMENTED",
        commit: { oid: "2222222bbbb" },
        author: { __typename: "User", login: "tolu-dev" },
      },
    ],
  },
  statusCheckRollup: {
    contexts: {
      pageInfo: { hasNextPage: false },
      nodes: [
        {
          __typename: "CheckRun",
          id: "CR_1",
          name: "build",
          status: "COMPLETED",
          conclusion: "SUCCESS",
          detailsUrl:
            "https://github.com/tallgrass/ledger-web/actions/runs/1001/job/1",
          isRequired: true,
          checkSuite: {
            workflowRun: {
              databaseId: 1001,
              event: "pull_request",
              workflow: { name: "Tests" },
            },
          },
        },
        {
          __typename: "StatusContext",
          id: "SC_2",
          context: "coverage",
          state: "FAILURE",
          targetUrl: null,
          isRequired: false,
        },
      ],
    },
  },
} satisfies GitHubPull;
