// The integration step exports issues from the core barrel. Then the relative
// import below becomes "@foreman-app/core".
import type { Account } from "@foreman-app/core";
// eslint-disable-next-line import-x/no-relative-packages -- the core barrel does not export issues yet
import type { IssueDetail, NormalizedIssue } from "../../../../core/src/issues";

/** GitHub's GraphQL `Actor`. */
export interface GitHubActor {
  __typename: string;
  login: string;
}

/** The fields the adapter selects on a GraphQL `Issue`. */
export interface GitHubIssue {
  id: string;
  number: number;
  title: string;
  url: string;
  updatedAt: string;
  /** Null when the account was deleted. */
  author: GitHubActor | null;
  repository: { name: string; owner: { login: string } };
  labels: { nodes: readonly { name: string }[] } | null;
  assignees: { nodes: readonly GitHubActor[] };
}

export interface GitHubIssueDetail extends GitHubIssue {
  state: "OPEN" | "CLOSED";
  body: string;
}

/** GitHub shows deleted accounts as this user. */
const ghost: Account = { login: "ghost", isBot: false };

const toAccount = ({ __typename, login }: GitHubActor): Account => ({
  login,
  isBot: __typename === "Bot",
});

export function normalizeIssue(issue: GitHubIssue): NormalizedIssue {
  return {
    id: issue.id,
    repo: {
      owner: issue.repository.owner.login,
      name: issue.repository.name,
    },
    number: issue.number,
    title: issue.title,
    url: issue.url,
    author: issue.author ? toAccount(issue.author) : ghost,
    labels: issue.labels?.nodes.map(({ name }) => name) ?? [],
    assignees: issue.assignees.nodes.map(toAccount),
    updatedAt: issue.updatedAt,
    latestRun: null,
  };
}

export function normalizeIssueDetail(issue: GitHubIssueDetail): IssueDetail {
  return {
    ...normalizeIssue(issue),
    state: issue.state === "OPEN" ? "open" : "closed",
    body: issue.body,
  };
}
