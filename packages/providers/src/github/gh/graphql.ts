import {
  type Log,
  type Profile,
  ProviderError,
  type RateInfo,
} from "@foreman-app/core";
import { type GhRunner, splitHeaders } from "./runner";

/** Every query selects these: the cost, and whose login answered. */
export const common = `
  rateLimit { cost limit remaining resetAt }
  viewer { login }`;

export interface GraphqlRequest {
  /** Names the request in the log. */
  id: string;
  query: string;
  variables?: Readonly<Record<string, unknown>>;
}

export interface GraphqlAnswer<T> {
  /** A field that GitHub could not answer is null. `errors` says which ones. */
  data: T & { rateLimit: RateInfo; viewer: { login: string } };
  errors: readonly { path?: readonly (string | number)[] }[];
  /** Rejects with what went wrong. For a partial answer without anything to use. */
  fail: () => never;
}

export type Graphql = <T>(request: GraphqlRequest) => Promise<GraphqlAnswer<T>>;

/** Parses JSON that `gh` printed. It rejects with a `ProviderError`. */
export function parseJson(text: string, id: string, log: Log): unknown {
  try {
    return JSON.parse(text);
  } catch {
    log("warn", id, "NOT_JSON");
    throw new ProviderError({ code: "failed" });
  }
}

/**
 * GraphQL through `gh`, for one account. It rejects with a `ProviderError`, but
 * not when GitHub answered in part: one organization that needs SSO must not
 * hide the others.
 */
export function createGraphql(
  runner: GhRunner,
  { hostAccount: { login } }: Pick<Profile, "hostAccount">,
  log: Log,
): Graphql {
  return async <T>({ id, query, variables = {} }: GraphqlRequest) => {
    const result = await runner.run({
      id,
      args: ["api", "graphql", "--include", "--input", "-"],
      stdin: JSON.stringify({ query, variables }),
    });
    const { headers, body } = splitHeaders(result.stdout);
    const failure = result.ok ? ({ code: "failed" } as const) : result.failure;
    const fail = (): never => {
      throw new ProviderError(failure);
    };
    // A failed request can come with an HTML page, or with nothing.
    if (!result.ok && !body.startsWith("{")) return fail();

    const { data, errors = [] } = parseJson(body, id, log) as {
      data?: GraphqlAnswer<T>["data"] | null;
      errors?: GraphqlAnswer<T>["errors"];
    };
    if (!data?.viewer) {
      if (result.ok) log("warn", id, "NO_DATA");
      return fail();
    }
    // Search leaves these organizations out without an error.
    if (headers["x-github-sso"]) log("debug", id, "SSO_PARTIAL");

    // All config dirs share one keychain. Without a login of its own, `gh`
    // answers with whichever one is there.
    if (login && data.viewer.login.toLowerCase() !== login.toLowerCase()) {
      log("warn", id, "OTHER_ACCOUNT");
      throw new ProviderError({ code: "notLoggedIn" });
    }
    return { data, errors, fail };
  };
}
