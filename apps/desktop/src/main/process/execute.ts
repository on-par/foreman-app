import { spawn } from "node:child_process";
import type { Readable } from "node:stream";
import type {
  Log,
  ProcessOptions,
  ProcessResult,
  StopSignal,
} from "@foreman-app/core";
import { errorCode } from "../../shared/log";

/** How long a stopped command may take to end by itself. */
const STOP_GRACE_MS = 5_000;
/** How long to wait for output that a leftover child process keeps open. */
const DRAIN_MS = 2_000;
const STDERR_CHARS = 65_536;

export interface Execution extends Omit<ProcessOptions, "signal"> {
  /** An absolute path. */
  file: string;
  args: readonly string[];
  /** The whole environment. Nothing is added to it. */
  env: Record<string, string>;
  cwd?: string;
  stdin?: string;
  /** Any of them stops the command. */
  signals: readonly StopSignal[];
  /** Names the command in the log. */
  id: string;
}

/** Splits only on newlines: `readline` also splits inside a JSON string. */
function readLines(stream: Readable, onLine: (line: string) => void) {
  let rest = "";
  const emit = (line: string) => onLine(line.replace(/\r$/, ""));
  stream.on("data", (chunk: string) => {
    const lines = (rest + chunk).split("\n");
    rest = lines.pop() ?? "";
    lines.forEach(emit);
  });
  stream.on("end", () => {
    if (rest) emit(rest);
  });
}

/** Runs one file to its end. Every expected failure is a result. */
export function execute(
  execution: Execution,
  log: Log,
): Promise<ProcessResult> {
  const { file, args, env, cwd, stdin, onLine, signals, timeoutMs, id } =
    execution;
  if (signals.some(({ aborted }) => aborted))
    return Promise.resolve({ status: "cancelled" });

  // Its own process group, so stopping it also stops what it started.
  const start = () =>
    spawn(file, args, {
      cwd,
      env,
      detached: true,
      stdio: [stdin === undefined ? "ignore" : "pipe", "pipe", "pipe"],
    });
  let child: ReturnType<typeof start>;
  try {
    child = start();
  } catch (error) {
    log("warn", id, errorCode(error));
    return Promise.resolve({ status: "failed", code: errorCode(error) });
  }

  return new Promise((resolve) => {
    let stopped: "cancelled" | "timedOut" | undefined;
    let stdout = "";
    let stderr = "";
    const timers: NodeJS.Timeout[] = [];
    const later = (ms: number, run: () => void) => {
      timers.push(setTimeout(run, ms));
    };

    const kill = (signal: NodeJS.Signals) => {
      if (child.pid === undefined) return;
      try {
        process.kill(-child.pid, signal);
      } catch (error) {
        log("debug", id, errorCode(error)); // ESRCH: all of it already ended.
      }
    };
    const stop = (reason: "cancelled" | "timedOut") => {
      if (stopped) return;
      stopped = reason;
      kill("SIGTERM");
      later(STOP_GRACE_MS, () => kill("SIGKILL"));
    };
    const cancel = () => stop("cancelled");
    const finish = (result: ProcessResult) => {
      timers.forEach(clearTimeout);
      for (const signal of signals) signal.removeEventListener("abort", cancel);
      resolve(result);
    };

    for (const signal of signals) signal.addEventListener("abort", cancel);
    if (timeoutMs !== undefined) later(timeoutMs, () => stop("timedOut"));

    child.stdout?.setEncoding("utf8");
    child.stderr?.setEncoding("utf8");
    child.stderr?.on("data", (chunk: string) => {
      stderr = (stderr + chunk).slice(-STDERR_CHARS);
    });
    if (onLine) {
      if (child.stdout)
        readLines(child.stdout, (line) => onLine(line, "stdout"));
      if (child.stderr)
        readLines(child.stderr, (line) => onLine(line, "stderr"));
    } else {
      child.stdout?.on("data", (chunk: string) => {
        stdout += chunk;
      });
    }
    // EPIPE when the command ends without reading its input.
    child.stdin?.on("error", (error) => log("debug", id, errorCode(error)));
    child.stdin?.end(stdin);

    child.on("error", (error) => {
      log("warn", id, errorCode(error));
      finish({ status: "failed", code: errorCode(error) });
    });
    child.on("exit", () => {
      later(DRAIN_MS, () => {
        log("debug", id, "OUTPUT_LEFT_OPEN");
        child.stdout?.destroy();
        child.stderr?.destroy();
      });
    });
    child.on("close", (exitCode) => {
      if (stopped) kill("SIGKILL"); // Whatever ignored the first signal.
      finish(
        stopped
          ? { status: stopped }
          : { status: "exited", exitCode, stdout, stderr },
      );
    });
  });
}
