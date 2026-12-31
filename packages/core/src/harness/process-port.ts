export interface ProcessSpec {
  /** A command's name, looked up on the user's PATH. Never a path or a shell line. */
  bin: string;
  args: readonly string[];
  /** Added to a small allow-list. The app's own environment is never passed on. */
  env?: Readonly<Record<string, string>>;
  cwd?: string;
  /** Written once, then closed. Without it the command has no input. */
  stdin?: string;
}

/** The part of an `AbortSignal` a port needs. Core has no DOM or Node types. */
export interface StopSignal {
  readonly aborted: boolean;
  addEventListener(type: "abort", listener: () => void): void;
  removeEventListener(type: "abort", listener: () => void): void;
}

export interface ProcessOptions {
  /** Gets every line as it arrives. `stdout` in the result is then empty. */
  onLine?: (line: string, stream: "stdout" | "stderr") => void;
  /** Stops the command and everything it started. */
  signal?: StopSignal;
  timeoutMs?: number;
}

export type ProcessResult =
  | {
      status: "exited";
      /** Null when something else killed it. */
      exitCode: number | null;
      stdout: string;
      /** Only the end of it, when it is long. Never log it. */
      stderr: string;
    }
  | { status: "notInstalled" | "cancelled" | "timedOut" }
  /** It is installed but did not start. `code` is the system's error code. */
  | { status: "failed"; code: string };

/** Runs a command. It answers every expected failure and never rejects. */
export interface ProcessPort {
  run(spec: ProcessSpec, options?: ProcessOptions): Promise<ProcessResult>;
}
