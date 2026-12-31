import { describe, expect, it } from "vitest";
import { defaultGhConfigDir } from "./gh";
import { parseAuthStatus } from "./login";

// Recorded from `gh auth status --hostname github.com --json hosts`, 2.108.0.
// Names, scopes and paths are made up.
const account = {
  active: true,
  host: "github.com",
  login: "mrivera",
  tokenSource: "keyring",
  gitProtocol: "https",
};
const print = (...accounts: object[]) =>
  JSON.stringify({ hosts: { "github.com": accounts } });

function parse(stdout: string) {
  const lines: string[] = [];
  const login = parseAuthStatus(stdout, (level, id, code) => {
    lines.push(`${level} ${id} ${code}`);
  });
  return { login, lines };
}

describe("parseAuthStatus", () => {
  it("reads the active account, not the first one", () => {
    const stdout = print(
      { ...account, active: false, login: "m-rivera-labs", state: "success" },
      { ...account, state: "success", scopes: "read:org, repo, workflow" },
    );
    expect(parse(stdout).login).toEqual({
      status: "connected",
      login: "mrivera",
    });
  });

  it.each([
    ["no login at all", '{"hosts":{}}', { status: "signedOut" }],
    [
      "a login on another host only",
      JSON.stringify({
        hosts: { "git.example.com": [{ ...account, state: "success" }] },
      }),
      { status: "signedOut" },
    ],
    [
      "a token GitHub refuses",
      print({
        ...account,
        state: "error",
        error: "HTTP 401: Bad credentials (https://api.github.com/)",
      }),
      { status: "expired" },
    ],
    [
      "no connection",
      print({
        ...account,
        state: "error",
        error:
          'Get "https://api.github.com/": dial tcp: lookup api.github.com: no such host',
      }),
      { status: "unknown", failure: { code: "network" } },
    ],
    [
      "a slow connection",
      print({ ...account, state: "timeout" }),
      { status: "unknown", failure: { code: "network" } },
    ],
    [
      "a problem at GitHub",
      print({ ...account, state: "error", error: "HTTP 502: Bad Gateway" }),
      { status: "unknown", failure: { code: "failed" } },
    ],
  ])("understands %s", (_name, stdout, expected) => {
    expect(parse(stdout).login).toEqual(expected);
  });

  it("does not call a login signed out when it cannot read the answer", () => {
    expect(parse("gh: something else")).toEqual({
      login: { status: "unknown", failure: { code: "failed" } },
      lines: ["warn gh.status SyntaxError"],
    });
  });
});

describe("defaultGhConfigDir", () => {
  it.each([
    [{}, "/home/m/.config/gh"],
    [{ XDG_CONFIG_HOME: "/xdg" }, "/xdg/gh"],
    [{ XDG_CONFIG_HOME: "/xdg", GH_CONFIG_DIR: "/own" }, "/own"],
    [{ GH_CONFIG_DIR: "relative" }, "/home/m/.config/gh"],
  ])("follows gh's own order for %j", (env, expected) => {
    expect(defaultGhConfigDir(env, "/home/m")).toBe(expected);
  });
});
