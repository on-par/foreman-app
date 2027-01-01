import { setMaxListeners } from "node:events";
import type { Log, ProcessPort, ProcessResult } from "@foreman-app/core";
import { childEnv } from "./env";
import { execute } from "./execute";
import { findBinary } from "./path";

/** Runs the user's own commands, with an environment built from an allow-list. */
export function createNodeProcess({
  userPath,
  env,
  shutdown,
  log,
}: {
  userPath: () => Promise<readonly string[]>;
  /** The app's own environment. */
  env: NodeJS.ProcessEnv;
  /** Stops everything that still runs. */
  shutdown: AbortSignal;
  log: Log;
}): ProcessPort & { ended: () => Promise<unknown> } {
  setMaxListeners(0, shutdown); // One for each running command.
  const running = new Set<Promise<ProcessResult>>();
  return {
    /** Once every command that runs now has ended. */
    ended: () => Promise.all(running),
    run: async (spec, { signal, ...options } = {}) => {
      const id = `process.${spec.bin}`;
      const path = await userPath();
      const file = await findBinary(spec.bin, path, log);
      if (!file) {
        log("debug", id, "NOT_INSTALLED");
        return { status: "notInstalled" };
      }
      const result = execute(
        {
          ...options,
          id,
          file,
          args: spec.args,
          env: childEnv(env, path, spec.env),
          cwd: spec.cwd,
          stdin: spec.stdin,
          signals: signal ? [shutdown, signal] : [shutdown],
        },
        log,
      );
      running.add(result);
      return result.finally(() => running.delete(result));
    },
  };
}
