import type { Log, RepoRef } from "@foreman-app/core";
import { checksSelection } from "../ci/args";
import { common, type GraphqlRequest } from "../gh/graphql";

/** Which PRs to list, as GitHub search terms, by alias. */
export type Searches = Readonly<Record<string, string>>;
/** Where each search goes on. One that has no more pages is left out. */
export type Cursors = Readonly<Record<string, string>>;

const search = (terms: string) =>
  `is:pr is:open archived:false sort:updated-desc ${terms}`;
const reviewRequested = search("review-requested:@me");

/** GitHub allows only these, so a name can never add a search term. */
const isRepo = ({ owner, name }: RepoRef) =>
  [owner, name].every((part) => /^[\w.-]+$/.test(part));

export function searchesFor(repos: readonly RepoRef[], log: Log): Searches {
  const valid = repos.filter(isRepo);
  if (valid.length < repos.length) log("warn", "gh.pulls", "BAD_REPO_NAME");
  const selected = valid.map(({ owner, name }) => `repo:${owner}/${name}`);
  return {
    requested: reviewRequested,
    authored: search("author:@me"),
    reviewed: search("reviewed-by:@me"),
    ...(selected.length > 0 && { repos: search(selected.join(" ")) }),
  };
}

export interface SearchPage {
  pageInfo: { hasNextPage: boolean; endCursor: string | null };
  nodes: readonly ({ id?: string } | null)[];
}

export interface SearchData {
  /** Every request the viewer has, on this page or not. */
  allRequested: Pick<SearchPage, "nodes"> | null;
  [alias: string]: SearchPage | Pick<SearchPage, "nodes"> | null;
}

/**
 * One request with every search in it (ADR 0007). It asks only for ids: GitHub
 * gives up after 10 seconds, and 50 whole PRs take longer than that.
 */
export function searchRequest(
  searches: Searches,
  cursors: Cursors,
): GraphqlRequest {
  const aliases = Object.keys(searches);
  const parameters = aliases.map(
    (alias) => `$${alias}: String!, $${alias}After: String`,
  );
  const selections = aliases.map(
    (alias) => `
  ${alias}: search(type: ISSUE, first: 50, query: $${alias}, after: $${alias}After) {
    pageInfo { hasNextPage endCursor }
    nodes { ... on PullRequest { id } }
  }`,
  );
  return {
    id: "gh.pulls",
    query: `
query PullSearch($allRequested: String!, ${parameters.join(", ")}) {
  ${common}
  allRequested: search(type: ISSUE, first: 100, query: $allRequested) {
    nodes { ... on PullRequest { id } }
  }${selections.join("")}
}`,
    variables: {
      allRequested: reviewRequested,
      ...searches,
      ...Object.fromEntries(
        Object.entries(cursors).map(([alias, cursor]) => [
          `${alias}After`,
          cursor,
        ]),
      ),
    },
  };
}

const pullFields = `
  id number title url isDraft updatedAt
  author { __typename login }
  repository { name owner { login } }
  headRefName baseRefName headRefOid
  additions deletions totalCommentsCount
  mergeable mergeStateStatus reviewDecision
  reviewThreads(first: 100) { nodes { isResolved } }
  reviewRequests(first: 20) {
    nodes {
      requestedReviewer {
        __typename
        ... on User { login }
        ... on Bot { login }
        ... on Mannequin { login }
      }
    }
  }
  latestReviews(first: 20) {
    nodes { state commit { oid } author { __typename login } }
  }`;

export const pullAlias = (index: number) => `pull${index}`;

/**
 * Whole PRs by id, checks included. `isRequired` takes the PR's own id, which a
 * search cannot give it, so each PR gets an alias and a variable.
 */
export function detailsRequest(ids: readonly string[]): GraphqlRequest {
  const parameters = ids.map((_, index) => `$id${index}: ID!`);
  const selections = ids.map(
    (_, index) => `
  ${pullAlias(index)}: node(id: $id${index}) {
    ... on PullRequest { ${pullFields} ${checksSelection(`pullRequestId: $id${index}`)} }
  }`,
  );
  return {
    id: "gh.pulls.details",
    query: `
query PullDetails(${parameters.join(", ")}) {
  ${common}${selections.join("")}
}`,
    variables: Object.fromEntries(ids.map((id, index) => [`id${index}`, id])),
  };
}

export const repositoriesRequest: GraphqlRequest = {
  id: "gh.repositories",
  query: `
query Repositories {
  ${common}
  viewer {
    repositories(
      first: 30
      affiliations: [OWNER, COLLABORATOR, ORGANIZATION_MEMBER]
      ownerAffiliations: [OWNER, COLLABORATOR, ORGANIZATION_MEMBER]
      isArchived: false, hasIssuesEnabled: true
      orderBy: { field: PUSHED_AT, direction: DESC }
    ) { nodes { name owner { login } } }
  }
}`,
};
