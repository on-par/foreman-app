import type {
  AgentEvent,
  HarnessAdapter,
  HarnessLogin,
} from "./harness-adapter";
import type {
  ProcessOptions,
  ProcessPort,
  ProcessResult,
  ProcessSpec,
} from "./process-port";

const line = (event: AgentEvent) => JSON.stringify(event);

/** What the fake harness prints: one run that works and one that fails. */
export const fakeHarnessRuns = [
  [
    line({ t: "session", sessionId: "fake-session" }),
    line({ t: "text", delta: "Looking at the test" }),
    line({ t: "tool", id: "tool-1", name: "edit", phase: "start" }),
    line({ t: "tool", id: "tool-1", name: "edit", phase: "end", ok: true }),
    "a line that is not an event",
    line({ t: "done", status: "ok", summary: "Fixed the test" }),
  ],
  [
    line({ t: "session", sessionId: "fake-session" }),
    line({ t: "done", status: "error", summary: "Usage limit reached" }),
  ],
] as const;

/** The fields each event must have, as text. */
const requiredFields: Partial<Record<string, readonly string[]>> = {
  session: ["sessionId"],
  text: ["delta"],
  message: ["text"],
  tool: ["id", "name", "phase"],
  done: ["status"],
};

function toEvent(text: string): AgentEvent | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return null; // The caller keeps the line as raw.
  }
  if (typeof parsed !== "object" || parsed === null) return null;
  const fields = parsed as Record<string, unknown>;
  const required =
    typeof fields.t === "string" ? requiredFields[fields.t] : undefined;
  return required?.every((name) => typeof fields[name] === "string")
    ? (parsed as AgentEvent)
    : null;
}

const loginEnv = (login: HarnessLogin | null): Record<string, string> =>
  login ? { FAKE_HARNESS_HOME: login.configDir } : {};

/** A harness for tests, whose CLI prints `AgentEvent`s as JSON lines. */
export function createFakeHarness(
  overrides: Partial<HarnessAdapter> = {},
): HarnessAdapter {
  return {
    id: "fake",
    name: "Fake harness",
    capabilities: {
      resume: true,
      followUp: true,
      permissionModes: ["readOnly", "edit"],
      mcp: false,
    },
    detect: () =>
      Promise.resolve({ installed: true, version: "1.0.0", signedIn: true }),
    command: ({ prompt, cwd, login, permissionMode, resumeSessionId }) => ({
      bin: "fake-harness",
      args: [
        `--mode=${permissionMode}`,
        ...(resumeSessionId ? [`--resume=${resumeSessionId}`] : []),
      ],
      env: loginEnv(login),
      cwd,
      stdin: prompt,
    }),
    parse: (text) => [toEvent(text) ?? { t: "raw", line: text }],
    ...overrides,
  };
}

type Exited = Extract<ProcessResult, { status: "exited" }>;

export interface FakeProcess extends ProcessPort {
  /** Every command so far, in order. */
  calls: ProcessSpec[];
}

/**
 * A process port that starts nothing. `answer` says how each command ends; what
 * it leaves out is a clean exit without output.
 */
export function createFakeProcess(
  answer: (
    spec: ProcessSpec,
  ) => Partial<Omit<Exited, "status">> | Exclude<ProcessResult, Exited>,
): FakeProcess {
  const calls: ProcessSpec[] = [];
  return {
    calls,
    run: (spec, { onLine, signal }: ProcessOptions = {}) => {
      calls.push(spec);
      if (signal?.aborted) return Promise.resolve({ status: "cancelled" });
      const given = answer(spec);
      if ("status" in given) return Promise.resolve(given);
      const result: Exited = {
        status: "exited",
        exitCode: 0,
        stdout: "",
        stderr: "",
        ...given,
      };
      if (!onLine) return Promise.resolve(result);
      for (const stream of ["stdout", "stderr"] as const)
        for (const text of result[stream].split("\n"))
          if (text) onLine(text, stream);
      return Promise.resolve({ ...result, stdout: "" });
    },
  };
}
