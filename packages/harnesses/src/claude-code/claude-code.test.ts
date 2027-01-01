import { readFileSync } from "node:fs";
import {
  createFakeProcess,
  harnessContract,
  type ProcessSpec,
  type RunRequest,
} from "@foreman-app/core";
import { describe, expect, it } from "vitest";
import { createHarnesses } from "../index";
import { createClaudeCode } from "./index";

/** Recorded from the real CLI with this adapter's own command, then scrubbed. */
const recorded = (name: string) =>
  readFileSync(new URL(`fixtures/${name}.jsonl`, import.meta.url), "utf8")
    .trim()
    .split("\n");
const edit = recorded("edit");
const notSignedIn = recorded("not-signed-in");

const idle = createFakeProcess(() => ({}));
const claude = createClaudeCode(idle, () => {}, "mrivera");

it("is in the registry", () => {
  expect(createHarnesses(idle, () => {}).map(({ id }) => id)).toContain(
    "claude-code",
  );
});

it.each(harnessContract(claude, [edit, notSignedIn]))(
  "keeps the contract: $name",
  ({ problems }) => {
    expect(problems()).toEqual([]);
  },
);

describe("parse", () => {
  const events = (lines: readonly string[]) =>
    lines.flatMap((line) => claude.parse(line)).filter(({ t }) => t !== "raw");

  it("reads a run that edits a file and is refused a push", () => {
    const summary = expect.stringContaining("I changed the minus") as string;
    expect(events(edit)).toEqual([
      { t: "session", sessionId: "00000000-0000-4000-8000-000000000001" },
      { t: "tool", id: "toolu_1", name: "Bash", phase: "start" },
      { t: "tool", id: "toolu_1", name: "", phase: "end", ok: true },
      { t: "tool", id: "toolu_2", name: "Edit", phase: "start" },
      { t: "tool", id: "toolu_2", name: "", phase: "end", ok: true },
      { t: "tool", id: "toolu_3", name: "Bash", phase: "start" },
      {
        t: "permission",
        id: "toolu_3",
        detail: expect.stringMatching(/^Bash: .*git push.*denied/) as string,
      },
      { t: "tool", id: "toolu_3", name: "", phase: "end", ok: false },
      { t: "message", text: summary },
      { t: "usage", tokens: 40055, costUsd: 0.00239786 },
      { t: "done", status: "ok", summary },
    ]);
  });

  it("ends in an error when the CLI is not signed in", () => {
    expect(events(notSignedIn).at(-1)).toEqual({
      t: "done",
      status: "error",
      summary: "Not logged in · Please run /login",
    });
  });

  it.each([
    [
      "the CLI's own reasons",
      { subtype: "error_during_execution", errors: ["No conversation found"] },
      "No conversation found",
    ],
    [
      "how it ended when the CLI gives no reason",
      { subtype: "error_max_turns", errors: [] },
      "Claude Code stopped before it finished (error_max_turns).",
    ],
  ])("explains an error with %s", (_name, fields, summary) => {
    const line = JSON.stringify({ type: "result", is_error: true, ...fields });
    expect(events([line]).at(-1)).toEqual({
      t: "done",
      status: "error",
      summary,
    });
  });
});

describe("command", () => {
  const request: RunRequest = {
    prompt: "--help; $(whoami)",
    cwd: "/worktrees/one",
    login: null,
    permissionMode: "edit",
  };
  const valueOf = (args: readonly string[], flag: string) =>
    args[args.indexOf(flag) + 1];

  it("gives the prompt as input, never as an argument", () => {
    const { args, stdin, cwd } = claude.command(request);
    expect(stdin).toBe(request.prompt);
    expect(args.join(" ")).not.toContain(request.prompt);
    expect(cwd).toBe(request.cwd);
  });

  it("selects the profile's login, or leaves the CLI its default", () => {
    const login = { configDir: "/profiles/work/claude" };
    const env = claude.command({ ...request, login }).env;
    expect(env).toMatchObject({
      USER: "mrivera",
      CLAUDE_CONFIG_DIR: login.configDir,
    });
    expect(claude.command(request).env).not.toHaveProperty("CLAUDE_CONFIG_DIR");
  });

  it("resumes a session only when asked", () => {
    const { args } = claude.command({ ...request, resumeSessionId: "one" });
    expect(valueOf(args, "--resume")).toBe("one");
    expect(claude.command(request).args).not.toContain("--resume");
  });

  it("allows commands only inside a sandbox they cannot leave", () => {
    const { args } = claude.command(request);
    expect(valueOf(args, "--allowedTools")).toBe("Bash");
    expect(JSON.parse(valueOf(args, "--settings") ?? "")).toMatchObject({
      sandbox: {
        enabled: true,
        failIfUnavailable: true,
        allowUnsandboxedCommands: false,
        network: { strictAllowlist: true },
        filesystem: {
          denyRead: expect.arrayContaining([
            "~/Library/Keychains",
            "~/**/gh/hosts.yml",
            "~/.npmrc",
          ]) as string[],
        },
      },
    });
  });

  it("gives each run its own package cache, for the caller to remove", () => {
    const one = claude.command(request);
    const two = claude.command({ ...request, cwd: "/worktrees/two" });
    expect(one.tempDir).not.toBe(two.tempDir);
    expect(one.env.npm_config_cache).toBe(`${one.tempDir}/npm`);
  });

  it("gives a read-only run no tool that changes anything", () => {
    const { args } = claude.command({ ...request, permissionMode: "readOnly" });
    expect(valueOf(args, "--tools")).toBe("Read,Glob,Grep");
    expect(args).not.toContain("--allowedTools");
  });

  it.each(["edit", "readOnly"] as const)(
    "ignores the project's settings and refuses a push in %s",
    (permissionMode) => {
      const { args } = claude.command({ ...request, permissionMode });
      expect(valueOf(args, "--setting-sources")).toBe("");
      expect(args).toContain("--strict-mcp-config");
      expect(args.slice(args.indexOf("--disallowedTools"))).toContain(
        "Bash(git push *)",
      );
      expect(args.join(" ")).not.toMatch(/--bare|dangerously|bypass/);
    },
  );
});

describe("detect", () => {
  const detect = async (
    status: ReturnType<Parameters<typeof createFakeProcess>[0]>,
  ) => {
    const lines: string[] = [];
    const answer = ({ args }: ProcessSpec) =>
      args[0] === "--version" ? { stdout: "2.1.355 (Claude Code)\n" } : status;
    const harness = createClaudeCode(
      createFakeProcess(answer),
      (level, id, code) => lines.push(`${level} ${id} ${code}`),
      "mrivera",
    );
    return { found: await harness.detect(null), lines };
  };

  it.each([
    [0, true],
    [1, false],
  ])("takes exit code %i of the status command", async (exitCode, signedIn) => {
    const { found, lines } = await detect({ exitCode });
    expect(found).toEqual({ installed: true, version: "2.1.355", signedIn });
    expect(lines).toEqual([]);
  });

  it("does not guess when the status command fails", async () => {
    const { found, lines } = await detect({ status: "timedOut" });
    expect(found).toMatchObject({ installed: true, signedIn: "unknown" });
    expect(lines).toEqual(["warn claude.status timedOut"]);
  });

  it("shows how to install a CLI that is missing", async () => {
    const missing = createFakeProcess(() => ({ status: "notInstalled" }));
    const harness = createClaudeCode(missing, () => {}, "mrivera");
    await expect(harness.detect(null)).resolves.toMatchObject({
      installed: false,
      install: { docsUrl: "https://code.claude.com/docs/en/setup" },
    });
  });
});
