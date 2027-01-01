import { describe, expect, it, vi } from "vitest";
import {
  fakeGraphql,
  graphqlAnswer,
  profile,
  type SentRequest,
} from "../gh/fixtures";
import { createGhRunner } from "../gh/runner";
import { githubPull } from "./fixtures";
import { createGitHost } from "./provider";

const repos = [{ owner: "tallgrass", name: "ledger-web" }];
const saml = "Resource protected by organization SAML enforcement.";

const found = (ids: readonly string[], endCursor: string | null = null) => ({
  pageInfo: { hasNextPage: endCursor !== null, endCursor },
  nodes: ids.map((id) => ({ id })),
});
/** Every PR asked for, as `pull0`, `pull1` and so on. */
const details = ({ variables }: SentRequest) =>
  Object.fromEntries(
    Object.values(variables).map((id, index) => [
      `pull${index}`,
      { ...githubPull, id },
    ]),
  );
const none = { allRequested: found([]), requested: found([]) };

function setup(
  search: (request: SentRequest) => ReturnType<typeof graphqlAnswer>,
  more: Parameters<typeof fakeGraphql>[0] = {},
) {
  const log = vi.fn();
  const process = fakeGraphql({
    PullSearch: search,
    PullDetails: (request) => graphqlAnswer(details(request)),
    ...more,
  });
  const host = createGitHost(
    createGhRunner(process, profile, log),
    profile,
    log,
  );
  return { host, process, log };
}

describe("listPullRequests", () => {
  it("lists a PR once, however many searches find it", async () => {
    const { host, process, log } = setup(() =>
      graphqlAnswer({
        allRequested: found(["PR_2"]),
        requested: found(["PR_2"]),
        authored: found(["PR_1"]),
        reviewed: found(["PR_2"]),
        repos: found(["PR_1", "PR_2", "PR_3"]),
      }),
    );
    const { items, nextCursor, limit } = await host.listPullRequests({ repos });

    expect(items.map((pr) => [pr.id, pr.reviewRequestedFromViewer])).toEqual([
      ["PR_2", true],
      ["PR_1", false],
      ["PR_3", false],
    ]);
    expect(items[0]).toMatchObject({
      requiredChecks: "passing",
      optionalChecks: "failing",
    });
    expect(nextCursor).toBeNull();
    expect(limit).toEqual({
      cost: 2,
      limit: 5000,
      remaining: 4900,
      resetAt: "2026-12-14T10:00:00Z",
    });
    expect(process.requests("PullSearch")).toHaveLength(1);
    expect(log).not.toHaveBeenCalled();
  });

  it("asks for PRs in groups small enough for GitHub", async () => {
    const ids = Array.from({ length: 23 }, (_, index) => `PR_${index}`);
    const { host, process } = setup(() =>
      graphqlAnswer({ ...none, authored: found(ids) }),
    );
    const { items } = await host.listPullRequests({ repos: [] });

    expect(items.map(({ id }) => id)).toEqual(ids);
    expect(
      process
        .requests("PullDetails")
        .map(({ variables }) => Object.keys(variables).length),
    ).toEqual([10, 10, 3]);
  });

  it("goes on only with the searches that have more", async () => {
    const { host, process } = setup(({ variables }) =>
      variables.authoredAfter
        ? graphqlAnswer({
            allRequested: found(["PR_2"]),
            authored: found(["PR_2"]),
          })
        : graphqlAnswer({ ...none, authored: found(["PR_1"], "c1") }),
    );
    const first = await host.listPullRequests({ repos });
    const second = await host.listPullRequests({
      repos,
      cursor: first.nextCursor ?? "",
    });

    expect(second).toMatchObject({
      items: [{ id: "PR_2", reviewRequestedFromViewer: true }],
      nextCursor: null,
    });
    const request = process.requests("PullSearch")[1];
    expect(request?.variables.authoredAfter).toBe("c1");
    expect(request?.variables).not.toHaveProperty("repos");
  });

  it("keeps the PRs it can read when one organization needs SSO", async () => {
    const { host, log } = setup(
      () => graphqlAnswer({ ...none, authored: found(["PR_1", "PR_2"]) }),
      {
        PullDetails: () =>
          graphqlAnswer({ pull0: null, pull1: githubPull }, [
            { message: saml, path: ["pull0"] },
          ]),
      },
    );
    const { items } = await host.listPullRequests({ repos: [] });

    expect(items).toHaveLength(1);
    expect(log.mock.calls).toEqual([
      ["warn", "gh.pulls.details", "ssoRequired:EXIT_1"],
      ["warn", "gh.pulls.details", "PULL_UNREADABLE"],
    ]);
  });

  it("does not call the list empty when nothing in it can be read", async () => {
    const { host } = setup(
      () => graphqlAnswer({ ...none, authored: found(["PR_1"]) }),
      {
        PullDetails: () =>
          graphqlAnswer({ pull0: null }, [{ message: saml, path: ["pull0"] }]),
      },
    );

    await expect(host.listPullRequests({ repos: [] })).rejects.toMatchObject({
      failure: { code: "ssoRequired", url: null },
    });
  });

  it("does not leave out the PRs of a search that failed", async () => {
    const { host } = setup(() =>
      graphqlAnswer({ ...none, authored: null, reviewed: found(["PR_1"]) }, [
        { message: "Something went wrong", path: ["authored"] },
      ]),
    );

    await expect(host.listPullRequests({ repos: [] })).rejects.toMatchObject({
      code: "failed",
    });
  });

  it("does not trust checks that GitHub answered with an error", async () => {
    const { host } = setup(
      () => graphqlAnswer({ ...none, authored: found(["PR_1"]) }),
      {
        PullDetails: () =>
          graphqlAnswer({ pull0: { ...githubPull, statusCheckRollup: null } }, [
            {
              message: "Something failed",
              path: ["pull0", "statusCheckRollup"],
            },
          ]),
      },
    );

    expect(await host.listPullRequests({ repos: [] })).toMatchObject({
      items: [{ requiredChecks: "pending" }],
    });
  });

  it("reads the rest of a long list of checks", async () => {
    const { contexts } = githubPull.statusCheckRollup;
    const failing = { ...contexts.nodes[1], id: "SC_9", isRequired: true };
    const { host } = setup(
      () => graphqlAnswer({ ...none, authored: found(["PR_1"]) }),
      {
        PullDetails: () =>
          graphqlAnswer({
            pull0: {
              ...githubPull,
              statusCheckRollup: {
                contexts: { ...contexts, pageInfo: { hasNextPage: true } },
              },
            },
          }),
        Checks: ({ variables }) =>
          graphqlAnswer({
            repository: {
              pullRequest: {
                statusCheckRollup: {
                  contexts: variables.cursor
                    ? { pageInfo: { hasNextPage: false }, nodes: [failing] }
                    : {
                        pageInfo: { hasNextPage: true, endCursor: "c1" },
                        nodes: contexts.nodes,
                      },
                },
              },
            },
          }),
      },
    );

    expect(await host.listPullRequests({ repos: [] })).toMatchObject({
      items: [{ requiredChecks: "failing" }],
    });
  });

  it("leaves out a repo name that would change the search", async () => {
    const { host, process, log } = setup(() => graphqlAnswer(none));
    await host.listPullRequests({
      repos: [...repos, { owner: "tallgrass", name: "x is:closed" }],
    });

    expect(process.requests("PullSearch")[0]?.variables.repos).toMatch(
      /repo:tallgrass\/ledger-web$/,
    );
    expect(log.mock.calls).toEqual([["warn", "gh.pulls", "BAD_REPO_NAME"]]);
  });

  it("rejects an answer that came from another account", async () => {
    const { host, log } = setup(() =>
      graphqlAnswer({ ...none, viewer: { login: "someone-else" } }),
    );

    await expect(host.listPullRequests({ repos })).rejects.toMatchObject({
      code: "notLoggedIn",
    });
    expect(log.mock.calls).toEqual([["warn", "gh.pulls", "OTHER_ACCOUNT"]]);
  });

  it("says when to try again after a rate limit", async () => {
    const { host } = setup(() =>
      graphqlAnswer(
        null,
        [{ message: "API rate limit already exceeded for user ID 1." }],
        { "X-Ratelimit-Remaining": "0", "X-Ratelimit-Reset": "1797240600" },
      ),
    );

    await expect(host.listPullRequests({ repos })).rejects.toMatchObject({
      failure: {
        code: "rateLimited",
        retryAt: new Date(1797240600 * 1000).toISOString(),
      },
    });
  });

  it("maps a GitHub error page, which is not JSON", async () => {
    const { host } = setup(() => ({
      exitCode: 1,
      stdout: "HTTP/2.0 502 Bad Gateway\r\n\r\n<html></html>",
      stderr: "gh: HTTP 502",
    }));

    await expect(host.listPullRequests({ repos })).rejects.toMatchObject({
      code: "network",
    });
  });
});

it("lists the viewer's repos and names the viewer", async () => {
  const { host } = setup(() => graphqlAnswer(none), {
    Repositories: () =>
      graphqlAnswer({
        viewer: {
          login: "mira-dev",
          repositories: {
            nodes: [
              { name: "ledger-web", owner: { login: "tallgrass" } },
              null,
            ],
          },
        },
      }),
    Viewer: () => graphqlAnswer({}),
  });

  expect(await host.listRepositories()).toEqual(repos);
  expect(await host.viewer()).toEqual({ login: "mira-dev" });
});
