import {
  type CheckRun,
  type CiProvider,
  type Log,
  type PrRef,
  type Profile,
  ProviderError,
} from "@foreman-app/core";
import {
  common,
  createGraphql,
  type Graphql,
  type GraphqlAnswer,
  parseJson,
} from "../gh/graphql";
import type { GhRunner } from "../gh/runner";
import { checksSelection, listRunsArgs } from "./args";
import { toCheckRuns, toWorkflowRuns } from "./normalise";

const query = `
query Checks($owner: String!, $name: String!, $number: Int!, $cursor: String) {
  ${common}
  repository(owner: $owner, name: $name) {
    pullRequest(number: $number) {
      ${checksSelection("pullRequestNumber: $number", ", after: $cursor")}
    }
  }
}`;

interface ChecksData {
  repository: {
    pullRequest: {
      statusCheckRollup: {
        contexts: {
          pageInfo: { hasNextPage: boolean; endCursor: string | null };
        };
      } | null;
    } | null;
  } | null;
}

/** Every check of a PR, page after page. It rejects rather than leave some out. */
export async function loadChecks(
  graphql: Graphql,
  { repo, number }: Pick<PrRef, "repo" | "number">,
  log: Log,
): Promise<CheckRun[]> {
  const pages: unknown[] = [];
  let cursor: string | null = null;
  do {
    const answer: GraphqlAnswer<ChecksData> = await graphql<ChecksData>({
      id: "gh.checks",
      query,
      variables: { ...repo, number, cursor },
    });
    const { data, errors, fail } = answer;
    if (errors.length > 0) return fail();
    pages.push({ data });
    const page =
      data.repository?.pullRequest?.statusCheckRollup?.contexts.pageInfo;
    cursor = page?.hasNextPage ? page.endCursor : null;
  } while (cursor);
  const checks = toCheckRuns(pages, log);
  if (!checks) throw new ProviderError({ code: "failed" });
  return checks;
}

/** Reads GitHub's checks and Actions runs. Re-running is a write (ADR 0005). */
export function createCiProvider(
  runner: GhRunner,
  profile: Pick<Profile, "hostAccount">,
  log: Log,
): CiProvider {
  const graphql = createGraphql(runner, profile, log);
  return {
    listChecks: (pr) => loadChecks(graphql, pr, log),
    listRuns: async (pr) => {
      const id = "gh.runs";
      const result = await runner.run({ id, args: listRunsArgs(pr) });
      if (!result.ok) throw new ProviderError(result.failure);
      const runs = toWorkflowRuns(parseJson(result.stdout, id, log), log);
      if (!runs) throw new ProviderError({ code: "failed" });
      return runs;
    },
  };
}
