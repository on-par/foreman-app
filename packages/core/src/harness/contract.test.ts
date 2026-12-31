import { describe, expect, it } from "vitest";
import {
  type AgentEvent,
  createFakeHarness,
  createFakeProcess,
  fakeHarnessRuns,
  type HarnessAdapter,
  harnessContract,
} from "./index";

const fake = createFakeHarness();
const request = {
  prompt: "Fix it",
  cwd: "/worktrees/one",
  login: null,
  permissionMode: "edit",
} as const;

describe("the fake harness", () => {
  it.each(harnessContract(fake, fakeHarnessRuns))("$name", ({ problems }) => {
    expect(problems()).toEqual([]);
  });

  it("runs through a fake process into events that end in done", async () => {
    const process = createFakeProcess(() => ({
      stdout: fakeHarnessRuns[0].join("\n"),
    }));
    const events: AgentEvent[] = [];
    const result = await process.run(fake.command(request), {
      onLine: (line) => events.push(...fake.parse(line)),
    });
    expect(result).toMatchObject({ status: "exited", exitCode: 0 });
    expect(events.map(({ t }) => t)).toEqual([
      "session",
      "text",
      "tool",
      "tool",
      "raw",
      "done",
    ]);
    expect(process.calls).toMatchObject([
      { bin: "fake-harness", cwd: request.cwd, stdin: request.prompt },
    ]);
  });
});

describe("harnessContract", () => {
  const failing = (overrides: Partial<HarnessAdapter>) =>
    harnessContract(createFakeHarness(overrides), fakeHarnessRuns)
      .filter(({ problems }) => problems().length > 0)
      .map(({ name }) => name);
  const withEnv = (env: Record<string, string>) =>
    failing({ command: (run) => ({ ...fake.command(run), env }) });

  it("catches an adapter that trusts the shape of a line", () => {
    const parse = (line: string): AgentEvent[] =>
      line.startsWith("{")
        ? [JSON.parse(line) as AgentEvent]
        : fake.parse(line);
    expect(failing({ parse })).toContain("parse never throws");
  });

  it("catches an adapter that drops unknown lines", () => {
    const parse = (line: string) =>
      fake.parse(line).filter(({ t }) => t !== "raw");
    expect(failing({ parse })).toEqual(["unknown lines become raw"]);
  });

  it("catches a run that goes on after done, or has none", () => {
    const chatty = (line: string): AgentEvent[] => [
      ...fake.parse(line),
      { t: "usage" },
    ];
    const silent = (line: string) =>
      fake.parse(line).filter(({ t }) => t !== "done");
    expect(failing({ parse: chatty })).toContain("every run ends in one done");
    expect(failing({ parse: silent })).toEqual(["every run ends in one done"]);
  });

  it("catches a secret in the environment by its name or its value", () => {
    expect(withEnv({ VENDOR_API_KEY: "x" })).toEqual([
      "command carries no secret",
    ]);
    expect(withEnv({ HARMLESS: `ghp_${"a".repeat(36)}` })).toEqual([
      "command carries no secret",
    ]);
    expect(withEnv({ MAX_OUTPUT_TOKENS: "4096" })).toEqual([]);
  });
});
