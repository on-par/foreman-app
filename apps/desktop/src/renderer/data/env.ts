import type { HarnessStatus, ToolStatus } from "@foreman-app/core";

export interface EnvData {
  /** Null while it is not known. */
  gh: ToolStatus | null;
  harnesses: readonly HarnessStatus[];
}

const stub: EnvData = { gh: null, harnesses: [] };

/** The tools on this computer. Stub: nothing is known. */
export const useEnv = (): EnvData => stub;
