import type { HarnessAdapter, Log, ProcessPort } from "@foreman-app/core";
import { createClaudeCode } from "./claude-code";

export * from "./claude-code";

/** The only list of harnesses the app reads, in the order the picker shows. */
export const createHarnesses = (
  process: ProcessPort,
  log: Log,
): readonly HarnessAdapter[] => [createClaudeCode(process, log)];
