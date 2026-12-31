import type { HarnessAdapter, ProcessPort } from "@foreman-app/core";

export * from "./claude-code";

/** The only list of harnesses the app reads, in the order the picker shows. */
export const createHarnesses: (
  process: ProcessPort,
) => readonly HarnessAdapter[] = () => [];
