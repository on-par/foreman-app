import type { ProcessSpec } from "./process-port";

/** Each adapter names its own. Core knows none of them. */
export type HarnessId = string;

/** The directory in which a harness keeps one login. */
export interface HarnessLogin {
  configDir: string;
}

/** How to install a tool. The app shows it and never runs it (ADR 0006). */
export interface InstallHint {
  command?: string;
  docsUrl: string;
}

export type ToolStatus =
  | { installed: true; version: string | null }
  | { installed: false; install: InstallHint };

export type HarnessDetection =
  | {
      installed: true;
      version?: string;
      /** `unknown` when the CLI has no status command of its own. */
      signedIn: boolean | "unknown";
    }
  | { installed: false; install: InstallHint };

export type HarnessStatus = HarnessDetection & { id: HarnessId; name: string };

/** `edit` allows changes inside the working directory and nothing wider. */
export type PermissionMode = "readOnly" | "edit";

export interface HarnessCapabilities {
  resume: boolean;
  followUp: boolean;
  permissionModes: readonly PermissionMode[];
  mcp: boolean;
}

export interface RunRequest {
  prompt: string;
  /** The worktree. */
  cwd: string;
  /** Null for the CLI's own default login. */
  login: HarnessLogin | null;
  permissionMode: PermissionMode;
  /** Continues that session instead of starting a new one. */
  resumeSessionId?: string;
}

export type HarnessCommand = ProcessSpec & {
  /** The login's variables, and never a credential. */
  env: Readonly<Record<string, string>>;
  cwd: string;
  /** Only this run uses it, outside `cwd`. The caller removes it afterwards. */
  tempDir?: string;
};

/** What a run reports, in the same words for every harness. */
export type AgentEvent =
  | { t: "session"; sessionId: string }
  | { t: "text"; delta: string }
  | { t: "message"; text: string }
  | {
      t: "tool";
      id: string;
      name: string;
      phase: "start" | "end";
      ok?: boolean;
    }
  | { t: "permission"; id: string; detail: string }
  | { t: "usage"; tokens?: number; costUsd?: number }
  | { t: "done"; status: "ok" | "error" | "cancelled"; summary?: string }
  /** A line the adapter does not know. It is kept, never dropped. */
  | { t: "raw"; line: string };

/**
 * Drives one agent CLI (ADR 0006). `command` and `parse` are pure. `detect` may
 * run the CLI's version and status commands and reads no credential file.
 */
export interface HarnessAdapter {
  id: HarnessId;
  /** Its display name. */
  name: string;
  capabilities: HarnessCapabilities;
  detect(login: HarnessLogin | null): Promise<HarnessDetection>;
  command(request: RunRequest): HarnessCommand;
  /** One line of stdout in, zero or more events out. */
  parse(line: string): AgentEvent[];
}
