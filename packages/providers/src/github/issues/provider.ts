import {
  type Log,
  type Profile,
  ProviderError,
  type TrackerProvider,
} from "@foreman-app/core";
import { common, createGraphql } from "../gh/graphql";
import type { GhRunner } from "../gh/runner";
import {
  type GitHubIssue,
  type GitHubIssueDetail,
  normalizeIssue,
  normalizeIssueDetail,
} from "./normalize";

const issueFields = `
  id number title url updatedAt
  author { __typename login }
  repository { name owner { login } }
  labels(first: 20) { nodes { name } }
  assignees(first: 10) { nodes { __typename login } }`;

const listQuery = `
query Issues($owner: String!, $name: String!, $cursor: String) {
  ${common}
  repository(owner: $owner, name: $name) {
    issues(
      first: 50, after: $cursor, states: OPEN
      orderBy: { field: UPDATED_AT, direction: DESC }
    ) {
      totalCount
      pageInfo { hasNextPage endCursor }
      nodes { ${issueFields} }
    }
  }
}`;

const getQuery = `
query Issue($owner: String!, $name: String!, $number: Int!) {
  ${common}
  repository(owner: $owner, name: $name) {
    issue(number: $number) { ${issueFields} state body }
  }
}`;

interface ListData {
  repository: {
    issues: {
      totalCount: number;
      pageInfo: { hasNextPage: boolean; endCursor: string | null };
      nodes: readonly (GitHubIssue | null)[];
    };
  } | null;
}

interface GetData {
  repository: { issue: GitHubIssueDetail | null } | null;
}

/** GitHub Issues for one account. It rejects with `ProviderError`. */
export function createTrackerProvider(
  runner: GhRunner,
  profile: Pick<Profile, "hostAccount">,
  log: Log,
): TrackerProvider {
  const graphql = createGraphql(runner, profile, log);
  return {
    listIssues: async ({ repo, cursor }) => {
      const { data, fail } = await graphql<ListData>({
        id: "gh.issues",
        query: listQuery,
        variables: { ...repo, cursor },
      });
      if (!data.repository) return fail();
      const { nodes, pageInfo, totalCount } = data.repository.issues;
      return {
        items: nodes.flatMap((issue) => (issue ? [normalizeIssue(issue)] : [])),
        totalCount,
        nextCursor: pageInfo.hasNextPage ? pageInfo.endCursor : null,
      };
    },

    getIssue: async ({ repo, number }) => {
      const { data, fail } = await graphql<GetData>({
        id: "gh.issue",
        query: getQuery,
        variables: { ...repo, number },
      });
      const issue = data.repository?.issue;
      return issue ? normalizeIssueDetail(issue) : fail();
    },

    comment: async ({ repo, number }, body) => {
      // Rejects when the login is another account's, which must not write.
      await graphql({ id: "gh.viewer", query: `query Viewer { ${common} }` });
      const result = await runner.run({
        id: "gh.issue.comment",
        args: [
          ...["issue", "comment", String(number)],
          ...["--repo", `${repo.owner}/${repo.name}`, "--body-file", "-"],
        ],
        stdin: body,
      });
      if (!result.ok) throw new ProviderError(result.failure);
    },
  };
}
