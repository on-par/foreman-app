import type { AgentEvent, HarnessAdapter, RunRequest } from "./harness-adapter";
import { hasSecretShape, isSecretName } from "./secret-shapes";

/** The stdout lines of one real run, scrubbed. */
export type RecordedRun = readonly string[];

/** One rule. `problems` is empty when the adapter keeps it. */
export interface HarnessCheck {
  name: string;
  problems: () => string[];
}

/** Lines no harness prints as an event. */
const unknownLines = [
  "plain text",
  "{",
  "null",
  "42",
  "[]",
  "{}",
  '"text"',
  '{"type":"foreman.unknown","t":"foreman.unknown"}',
];

/** The line cut short, and with each of its fields replaced by null. */
function damaged(line: string): string[] {
  const cut = line.slice(0, Math.floor(line.length / 2));
  let parsed: unknown;
  try {
    parsed = JSON.parse(line);
  } catch {
    return [cut]; // Not JSON, so it has no fields to replace.
  }
  if (typeof parsed !== "object" || parsed === null) return [cut];
  return [
    cut,
    ...Object.keys(parsed).map((key) =>
      JSON.stringify({ ...parsed, [key]: null }),
    ),
  ];
}

const requests = ({ capabilities }: HarnessAdapter): RunRequest[] =>
  capabilities.permissionModes.flatMap((permissionMode) =>
    [null, { configDir: "/profiles/work/harness" }].flatMap((login) => {
      const request: RunRequest = {
        prompt: "Fix the failing test",
        cwd: "/worktrees/one",
        login,
        permissionMode,
      };
      return capabilities.resume
        ? [request, { ...request, resumeSessionId: "session-1" }]
        : [request];
    }),
  );

/**
 * The rules every adapter keeps (ADR 0006). It uses no test runner, so an
 * adapter's test runs each check and expects no problems:
 *
 *   it.each(harnessContract(adapter, runs))("$name", ({ problems }) => {
 *     expect(problems()).toEqual([]);
 *   });
 *
 * `runs` are recorded from the real CLI and include one that failed.
 */
export function harnessContract(
  adapter: HarnessAdapter,
  runs: readonly [RecordedRun, ...RecordedRun[]],
): HarnessCheck[] {
  /** The first rule reports what was thrown. The others see no events. */
  const parse = (line: string): { events: AgentEvent[]; thrown: string[] } => {
    try {
      return { events: adapter.parse(line), thrown: [] };
    } catch (error) {
      const thrown = [`parse threw ${String(error)} on: ${line}`];
      return { events: [], thrown };
    }
  };
  return [
    {
      name: "parse never throws",
      problems: () => {
        const lines = runs.flat();
        return [
          "",
          ...unknownLines,
          ...lines,
          ...lines.flatMap(damaged),
        ].flatMap((line) => parse(line).thrown);
      },
    },
    {
      name: "unknown lines become raw",
      problems: () =>
        unknownLines.flatMap((line) => {
          const [event, ...others] = parse(line).events;
          return event?.t === "raw" && event.line === line && !others.length
            ? []
            : [`not kept as raw: ${line}`];
        }),
    },
    {
      name: "every run ends in one done",
      problems: () =>
        runs.flatMap((run, index) => {
          const events: AgentEvent[] = run.flatMap(
            (line) => parse(line).events,
          );
          const dones = events.filter(({ t }) => t === "done").length;
          return dones === 1 && events.at(-1)?.t === "done"
            ? []
            : [`run ${index} has ${dones} done events or does not end in one`];
        }),
    },
    {
      name: "command carries no secret",
      problems: () =>
        requests(adapter).flatMap((request) => {
          const { env, args, stdin = "" } = adapter.command(request);
          return [
            ...Object.entries(env)
              .filter(
                ([key, value]) => isSecretName(key) || hasSecretShape(value),
              )
              .map(([key]) => `secret-shaped env: ${key}`),
            ...([...args, stdin].some(hasSecretShape)
              ? ["secret-shaped argument or input"]
              : []),
          ];
        }),
    },
  ];
}
