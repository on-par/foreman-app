import type { Log, ProcessPort, StopSignal } from "@foreman-app/core";
import { JobProblem, Stopped } from "./problem";

const LOCAL_MS = 5 * 60_000;
/** The first fetch of a large repository takes a while. */
export const NETWORK_MS = 30 * 60_000;

/**
 * Only what the app itself passes counts. The user's own settings could send a
 * push to another address or account, and a repository's could run programs.
 */
const isolated = {
  GIT_CONFIG_GLOBAL: "/dev/null",
  GIT_CONFIG_NOSYSTEM: "1",
  GIT_TERMINAL_PROMPT: "0",
  GIT_NO_LAZY_FETCH: "1",
  GIT_ALLOW_PROTOCOL: "https:file",
  LC_ALL: "C", // The app reads git's messages, so they must be in English.
};
const settings = [
  "core.hooksPath=/dev/null",
  "core.fsmonitor=false",
  "gc.auto=0",
  "maintenance.auto=false",
  // macOS turns this on, and git then rewrites the names it is given. One that
  // differs from the repository's would not exclude a submodule any more.
  "core.precomposeunicode=false",
].flatMap((setting) => ["-c", setting]);

export interface GitCommand {
  /** Names the command in the log. */
  id: string;
  args: readonly string[];
  cwd?: string;
  env?: Readonly<Record<string, string>>;
  signal?: StopSignal;
  timeoutMs?: number;
}

export interface GitResult {
  exitCode: number | null;
  stdout: string;
  /** It can hold names from the repository. Never log it. */
  stderr: string;
}

export type Git = ReturnType<typeof createGit>;

/** The user's `git`, without anybody's settings, hooks or credentials. */
export function createGit(process: ProcessPort, log: Log) {
  /** Answers also when git fails. */
  const attempt = async ({
    id,
    args,
    cwd,
    env,
    signal,
    timeoutMs = LOCAL_MS,
  }: GitCommand): Promise<GitResult> => {
    const result = await process.run(
      {
        bin: "git",
        args: [...settings, ...args],
        env: { ...isolated, ...env },
        cwd,
      },
      { signal, timeoutMs },
    );
    switch (result.status) {
      case "exited":
        if (result.exitCode !== 0) log("debug", id, `EXIT_${result.exitCode}`);
        return result;
      case "cancelled":
        throw new Stopped();
      case "notInstalled":
        throw new JobProblem(
          "Git is not installed. Run xcode-select --install in Terminal, then start the job again.",
          "GIT_NOT_INSTALLED",
        );
      case "timedOut":
        throw new JobProblem(
          "Git took too long and was stopped. Start the job again.",
          "GIT_TIMED_OUT",
        );
      case "failed":
        throw new JobProblem("Git could not start.", result.code);
    }
  };

  return {
    attempt,
    /** What git printed. It rejects when git fails, which only a bug explains. */
    run: async (command: GitCommand): Promise<string> => {
      const { exitCode, stdout } = await attempt(command);
      if (exitCode === 0) return stdout;
      throw new JobProblem(
        "Git could not prepare the work for this job.",
        `EXIT_${exitCode}`,
      );
    },
  };
}
