import type { Account, IssueDetail, NormalizedIssue } from "@foreman-app/core";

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

export const toAccount = (actor: GitHubActor | null): Account =>
  actor ? { login: actor.login, isBot: actor.__typename === "Bot" } : ghost;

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
    author: toAccount(issue.author),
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
