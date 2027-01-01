import type { HarnessStatus, ToolStatus } from "@foreman-app/core";
import { useEffect, useSyncExternalStore } from "react";
import { errorCode, log } from "../../shared/log";

export interface EnvData {
  /** Null while it is not known. */
  gh: ToolStatus | null;
  harnesses: readonly HarnessStatus[];
}

// One answer for the whole page, because more than one hook reads it.
let known: EnvData = { gh: null, harnesses: [] };
let newest = 0;
const listeners = new Set<() => void>();

/** Looks for the tools again. The last answer stays until the new one is here. */
export function detectEnv(): void {
  const request = ++newest;
  window.foreman.invoke("env:detect").then(
    (found) => {
      if (request !== newest) return;
      known = found;
      for (const listener of listeners) listener();
    },
    (error: unknown) => log("warn", "env.detect", errorCode(error)),
  );
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** The tools on this computer, and the logins of the active profile. */
export function useEnv(): EnvData {
  useEffect(() => {
    if (newest === 0) detectEnv();
  }, []);
  return useSyncExternalStore(subscribe, () => known);
}
