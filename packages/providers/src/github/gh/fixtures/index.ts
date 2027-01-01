import {
  createFakeProcess,
  type FakeProcess,
  type ProcessResult,
  type ProcessSpec,
  type Profile,
} from "@foreman-app/core";

export const profile: Pick<Profile, "hostAccount"> = {
  hostAccount: {
    provider: "github",
    host: "github.com",
    configDir: "/data/profiles/p1/gh",
    login: "mira-dev",
  },
};

const common = {
  rateLimit: {
    cost: 1,
    limit: 5000,
    remaining: 4900,
    resetAt: "2026-12-14T10:00:00Z",
  },
  viewer: { login: "mira-dev" },
};

type Answer = Partial<
  Omit<Extract<ProcessResult, { status: "exited" }>, "status">
>;

/** What `gh api graphql --include` prints. Errors make it exit with 1. */
export const graphqlAnswer = (
  data: object | null,
  errors: readonly { message: string; path?: readonly unknown[] }[] = [],
  headers: Readonly<Record<string, string>> = {},
): Answer => ({
  exitCode: errors.length > 0 ? 1 : 0,
  stdout: [
    "HTTP/2.0 200 OK",
    ...Object.entries(headers).map(([name, value]) => `${name}: ${value}`),
    "",
    JSON.stringify({
      data: data && { ...common, ...data },
      ...(errors.length > 0 && { errors }),
    }),
  ].join("\r\n"),
  stderr: errors.map(({ message }) => `gh: ${message}`).join("\n"),
});

export interface SentRequest {
  query: string;
  variables: Record<string, unknown>;
}

const sent = ({ stdin }: ProcessSpec) => JSON.parse(stdin ?? "") as SentRequest;

/** A `gh` that answers GraphQL requests, by the name of their operation. */
export function fakeGraphql(
  answers: Readonly<Record<string, (request: SentRequest) => Answer>>,
): FakeProcess & { requests: (operation: string) => SentRequest[] } {
  const operationOf = ({ query }: SentRequest) =>
    /query (\w+)/.exec(query)?.[1] ?? "";
  const process = createFakeProcess((spec) => {
    const request = sent(spec);
    return answers[operationOf(request)]?.(request) ?? { exitCode: 1 };
  });
  return {
    ...process,
    requests: (operation) =>
      process.calls
        .map(sent)
        .filter((request) => operationOf(request) === operation),
  };
}
