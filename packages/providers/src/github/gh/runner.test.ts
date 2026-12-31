import {
  createFakeProcess,
  type ProcessResult,
  type ProviderFailure,
} from "@foreman-app/core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { profile } from "./fixtures";
import { createGhRunner } from "./runner";

const now = new Date("2026-12-14T09:00:00Z");
beforeEach(() => vi.useFakeTimers({ now }));
afterEach(() => vi.useRealTimers());

const command = { id: "gh.test", args: ["api", "user"] };
const setup = (answer: Parameters<typeof createFakeProcess>[0]) => {
  const log = vi.fn();
  const process = createFakeProcess(answer);
  return { log, process, runner: createGhRunner(process, profile, log) };
};

describe("createGhRunner", () => {
  it("uses the login and host of its profile", async () => {
    const { runner, process, log } = setup(() => ({ stdout: "ok" }));

    expect(await runner.run({ ...command, stdin: "text" })).toEqual({
      ok: true,
      stdout: "ok",
    });
    expect(process.calls).toMatchObject([
      {
        bin: "gh",
        args: ["api", "user"],
        stdin: "text",
        env: { GH_CONFIG_DIR: "/data/profiles/p1/gh", GH_HOST: "github.com" },
      },
    ]);
    expect(log).not.toHaveBeenCalled();
  });

  it("returns GitHub's refusal, and logs only the status", async () => {
    const { runner, log } = setup(() => ({
      exitCode: 1,
      stderr: "gh: Required status check is failing (HTTP 405)\n",
    }));

    expect(await runner.run(command)).toMatchObject({
      ok: false,
      failure: { code: "failed" },
      refusal: "gh: Required status check is failing (HTTP 405)",
    });
    expect(log.mock.calls).toEqual([["warn", "gh.test", "failed:HTTP_405"]]);
  });

  it.each<[string, string, ProviderFailure]>([
    [
      "no login",
      "To get started with GitHub CLI, please run:  gh auth login",
      { code: "notLoggedIn" },
    ],
    [
      "an expired login",
      "gh: Bad credentials (HTTP 401)",
      { code: "notLoggedIn" },
    ],
    [
      "no connection",
      "error connecting to api.github.com\ncheck your internet connection",
      { code: "network" },
    ],
    ["GitHub giving up", "gh: HTTP 502", { code: "network" }],
    [
      "an organization that needs SSO",
      "gh: Resource protected by organization SAML enforcement. (HTTP 403)\nAuthorize in your web browser:  https://github.com/orgs/tallgrass/sso?authorization_request=A1",
      {
        code: "ssoRequired",
        url: "https://github.com/orgs/tallgrass/sso?authorization_request=A1",
      },
    ],
    [
      "an SSO link to another host",
      "gh: Resource protected by organization SAML enforcement. https://github.com.example/sso?a=1",
      { code: "ssoRequired", url: null },
    ],
  ])("tells %s from other failures", async (_, stderr, failure) => {
    const { runner } = setup(() => ({ exitCode: 1, stderr }));

    expect(await runner.run(command)).toMatchObject({ ok: false, failure });
  });

  it.each([
    [
      "when the hour's limit resets",
      "gh: API rate limit exceeded for user ID 1. (HTTP 403)",
      "X-Ratelimit-Remaining: 0\r\nX-Ratelimit-Reset: 1797240600",
      new Date(1797240600 * 1000).toISOString(),
    ],
    [
      "after the pause GitHub asks for",
      "gh: You have exceeded a secondary rate limit (HTTP 403)",
      "Retry-After: 90\r\nX-Ratelimit-Remaining: 4000",
      "2026-12-14T09:01:30.000Z",
    ],
    [
      "in a minute when GitHub does not say",
      "gh: You have exceeded a secondary rate limit (HTTP 403)",
      "X-Ratelimit-Remaining: 4000\r\nX-Ratelimit-Reset: 1797240600",
      "2026-12-14T09:01:00.000Z",
    ],
  ])("retries a rate limit %s", async (_, stderr, headers, retryAt) => {
    const stdout = `HTTP/2.0 403 Forbidden\r\n${headers}\r\n\r\n{}`;
    const { runner } = setup(() => ({ exitCode: 1, stdout, stderr }));

    expect(await runner.run(command)).toMatchObject({
      failure: { code: "rateLimited", retryAt },
    });
  });

  it.each<[ProcessResult, ProviderFailure["code"]]>([
    [{ status: "notInstalled" }, "notInstalled"],
    [{ status: "timedOut" }, "network"],
    [{ status: "failed", code: "EACCES" }, "failed"],
  ])("maps a command that ended as %o", async (result, code) => {
    const { runner, log } = setup(() => result);

    expect(await runner.run(command)).toMatchObject({ failure: { code } });
    expect(log.mock.calls).toEqual([["warn", "gh.test", result.status]]);
  });
});
