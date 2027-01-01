import {
  type GitHostProvider,
  type Log,
  type NormalizedPR,
  type Profile,
  ProviderError,
  providerOutcome,
  type RateInfo,
} from "@foreman-app/core";
import { toCheckRuns } from "../ci/normalise";
import { loadChecks } from "../ci/provider";
import { common, createGraphql } from "../gh/graphql";
import type { GhRunner } from "../gh/runner";
import { type GitHubPull, normalizePull } from "./normalise";
import {
  type Cursors,
  detailsRequest,
  pullAlias,
  repositoriesRequest,
  type SearchData,
  type SearchPage,
  searchesFor,
  searchRequest,
} from "./query";

/** GitHub takes about 0.3 seconds per PR and gives up after 10. */
const PULLS_PER_REQUEST = 10;
const REQUESTS_AT_ONCE = 5;

/** What several requests cost together, and the least that is left. */
const addRates = (rates: readonly RateInfo[]): RateInfo =>
  rates.reduce((sum, rate) => ({
    ...(rate.remaining < sum.remaining ? rate : sum),
    cost: sum.cost + rate.cost,
  }));

/** Runs `work` on every item, a few at a time, and keeps their order. */
async function mapSome<T, R>(
  items: readonly T[],
  work: (item: T) => Promise<R>,
): Promise<R[]> {
  const results: R[] = [];
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const index = next++;
      results[index] = await work(items[index] as T);
    }
  };
  await Promise.all(Array.from({ length: REQUESTS_AT_ONCE }, worker));
  return results;
}

function readCursors(cursor: string, log: Log): Cursors {
  try {
    return JSON.parse(cursor) as Cursors;
  } catch {
    log("warn", "gh.pulls", "BAD_CURSOR");
    throw new ProviderError({ code: "failed" });
  }
}

/** Reads GitHub's pull requests for one account (ADR 0007, 0008). */
export function createGitHost(
  runner: GhRunner,
  profile: Pick<Profile, "hostAccount">,
  log: Log,
): GitHostProvider {
  const graphql = createGraphql(runner, profile, log);

  const loadPulls = async (
    ids: readonly string[],
    requested: ReadonlySet<string>,
  ) => {
    const answer = await graphql<Partial<Record<string, GitHubPull | null>>>(
      detailsRequest(ids),
    );
    const { data, errors } = answer;

    const toPull = async (index: number): Promise<NormalizedPR[]> => {
      const alias = pullAlias(index);
      const pull = data[alias];
      // Null when it is gone, or when its organization needs SSO.
      if (!pull?.id) {
        log("warn", "gh.pulls.details", "PULL_UNREADABLE");
        return [];
      }
      const hasCheckErrors = errors.some(
        ({ path }) => path?.[0] === alias && path[1] === "statusCheckRollup",
      );
      if (hasCheckErrors) log("warn", "gh.pulls.details", "CHECKS_UNREADABLE");
      const hasMoreChecks =
        pull.statusCheckRollup?.contexts.pageInfo.hasNextPage;
      const repo = {
        owner: pull.repository.owner.login,
        name: pull.repository.name,
      };
      let checks = hasCheckErrors
        ? null
        : toCheckRuns([{ data: { repository: { pullRequest: pull } } }], log);
      if (checks && hasMoreChecks) {
        const { number } = pull;
        const every = loadChecks(graphql, { repo, number }, log);
        const outcome = await providerOutcome(every, log, "gh.checks");
        checks = outcome.ok ? outcome.value : null;
      }
      return [normalizePull(pull, checks, requested.has(pull.id))];
    };
    const pulls = await Promise.all(ids.map((_, index) => toPull(index)));
    return { pulls: pulls.flat(), answer };
  };

  return {
    id: "github",
    host: profile.hostAccount.host,

    viewer: async () => {
      const { data } = await graphql({
        id: "gh.viewer",
        query: `query Viewer { ${common} }`,
      });
      return { login: data.viewer.login };
    },

    listRepositories: async () => {
      const { data, fail } = await graphql<{
        viewer: {
          repositories: {
            nodes: readonly ({
              name: string;
              owner: { login: string };
            } | null)[];
          } | null;
        };
      }>(repositoriesRequest);
      const { repositories } = data.viewer;
      if (!repositories) return fail();
      return repositories.nodes.flatMap((repo) =>
        repo ? [{ owner: repo.owner.login, name: repo.name }] : [],
      );
    },

    listPullRequests: async ({ repos, cursor }) => {
      const all = searchesFor(repos, log);
      const cursors =
        cursor === undefined ? undefined : readCursors(cursor, log);
      const searches = cursors
        ? Object.fromEntries(
            Object.entries(all).filter(([alias]) => cursors[alias]),
          )
        : all;
      const answer = await graphql<SearchData>(
        searchRequest(searches, cursors ?? {}),
      );
      const { data } = answer;
      // Without one of the searches, its PRs would seem to be gone.
      const isCut = answer.errors.some(({ path }) => {
        const alias = path?.[0];
        return typeof alias === "string" && alias in searches && !data[alias];
      });
      if (isCut) return answer.fail();

      const pages = Object.keys(searches).map(
        (alias) => [alias, data[alias] as SearchPage | null] as const,
      );
      const idsOf = (page: Pick<SearchPage, "nodes"> | null) =>
        page?.nodes.flatMap((node) => node?.id ?? []) ?? [];
      const requested = new Set(
        [data.allRequested, data.requested ?? null].flatMap(idsOf),
      );
      const ids = [...new Set(pages.flatMap(([, page]) => idsOf(page)))];

      const batches: string[][] = [];
      for (let start = 0; start < ids.length; start += PULLS_PER_REQUEST)
        batches.push(ids.slice(start, start + PULLS_PER_REQUEST));
      const loaded = await mapSome(batches, (batch) =>
        loadPulls(batch, requested),
      );
      const items = loaded.flatMap(({ pulls }) => pulls);
      // An empty list would say there is nothing to do.
      const answers = [answer, ...loaded.map((batch) => batch.answer)];
      const failed = answers.find(({ errors }) => errors.length > 0);
      if (failed && items.length === 0) return failed.fail();

      const next = pages.flatMap(([alias, page]) =>
        page?.pageInfo.hasNextPage ? [[alias, page.pageInfo.endCursor]] : [],
      );
      return {
        items,
        nextCursor:
          next.length > 0 ? JSON.stringify(Object.fromEntries(next)) : null,
        limit: addRates(answers.map((each) => each.data.rateLimit)),
      };
    },
  };
}
