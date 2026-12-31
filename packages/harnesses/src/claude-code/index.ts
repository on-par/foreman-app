import { userInfo } from "node:os";
import type { HarnessAdapter, Log, ProcessPort } from "@foreman-app/core";
import { claudeCommand } from "./command";
import { detectClaude } from "./detect";
import { parseClaudeLine } from "./parse";

/** Drives the user's own `claude` CLI (ADR 0006). */
export function createClaudeCode(
  process: ProcessPort,
  log: Log,
  user: string = userInfo().username,
): HarnessAdapter {
  return {
    id: "claude-code",
    name: "Claude Code",
    capabilities: {
      resume: true,
      followUp: true,
      permissionModes: ["readOnly", "edit"],
      // A run loads no MCP server yet.
      mcp: false,
    },
    detect: (login) => detectClaude(process, log, user, login),
    command: (request) => claudeCommand(user, request),
    parse: parseClaudeLine,
  };
}
