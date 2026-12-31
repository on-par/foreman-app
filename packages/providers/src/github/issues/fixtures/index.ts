import type { GitHubIssueDetail } from "../normalize";

/** Shaped like a real `gh api graphql` response, with every value made up. */
export const githubIssue: GitHubIssueDetail = {
  id: "I_ledgerweb239",
  number: 239,
  title: "CSV import drops rows with a trailing comma",
  url: "https://github.com/tallgrass/ledger-web/issues/239",
  state: "OPEN",
  updatedAt: "2026-12-13T14:48:00Z",
  author: { __typename: "User", login: "tolu-dev" },
  repository: { name: "ledger-web", owner: { login: "tallgrass" } },
  labels: { nodes: [{ name: "bug" }, { name: "imports" }] },
  assignees: { nodes: [{ __typename: "User", login: "jkim-dev" }] },
  body: "Rows that end in `,` are **skipped**.",
};
