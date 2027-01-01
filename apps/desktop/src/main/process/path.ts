import { constants } from "node:fs";
import { access, stat } from "node:fs/promises";
import { userInfo } from "node:os";
import { delimiter, isAbsolute, join, resolve } from "node:path";
import type { Log } from "@foreman-app/core";
import { errorCode } from "../../shared/log";
import { childEnv } from "./env";
import { execute } from "./execute";

const SHELL_TIMEOUT_MS = 10_000;
const MARK = "__FOREMAN_PATH__";
/** Every shell can run this. The marks set it apart from what startup files print. */
const printPath = `echo ${MARK}; /usr/bin/printenv PATH; echo ${MARK}`;

/** Where commands usually are, for when the login shell does not say. */
export const fallbackPath = (home: string | undefined): string[] => [
  "/opt/homebrew/bin",
  "/opt/homebrew/sbin",
  "/usr/local/bin",
  ...(home ? [join(home, ".local/bin")] : []),
  "/usr/bin",
  "/bin",
  "/usr/sbin",
  "/sbin",
];

/** The directories the shell printed, or none. A relative one is never safe. */
function parsePath(stdout: string): string[] {
  const printed = stdout.split(MARK)[1]?.trim() ?? "";
  return [...new Set(printed.split(delimiter).filter(isAbsolute))];
}

/** A directory of stand-in commands for the e2e tests. A packaged app ignores it. */
export function testBinDir(
  isPackaged: boolean,
  env: NodeJS.ProcessEnv,
): string | null {
  return !isPackaged && env.FOREMAN_BIN_DIR
    ? resolve(env.FOREMAN_BIN_DIR)
    : null;
}

/**
 * The user's PATH, asked once from their login shell. An app opened from Finder
 * gets a PATH without Homebrew or anything else the user installed.
 */
export function createUserPath({
  env,
  binDir,
  log,
}: {
  env: NodeJS.ProcessEnv;
  /** Searched first. */
  binDir: string | null;
  log: Log;
}): () => Promise<readonly string[]> {
  const ask = async (): Promise<string[]> => {
    const fallback = fallbackPath(env.HOME);
    const result = await execute(
      {
        id: "path.shell",
        file: env.SHELL ?? userInfo().shell ?? "/bin/zsh",
        args: ["-ilc", printPath],
        env: childEnv(env, fallback),
        signals: [],
        timeoutMs: SHELL_TIMEOUT_MS,
      },
      log,
    );
    const path = result.status === "exited" ? parsePath(result.stdout) : [];
    // The usual places too: the user may install Homebrew while the app runs.
    if (path.length > 0) return [...new Set([...path, ...fallback])];
    log("warn", "path.shell", "USING_FALLBACK");
    return fallback;
  };
  let path: Promise<readonly string[]> | undefined;
  return () =>
    (path ??= ask().then((dirs) => (binDir ? [binDir, ...dirs] : dirs)));
}

/** The first executable file called `bin`, or null when there is none. */
export async function findBinary(
  bin: string,
  path: readonly string[],
  log: Log,
): Promise<string | null> {
  for (const dir of path) {
    const file = join(dir, bin);
    try {
      await access(file, constants.X_OK);
      if ((await stat(file)).isFile()) return file;
    } catch (error) {
      const code = errorCode(error);
      // Not in this directory, which is the usual case.
      if (code !== "ENOENT") log("debug", "path.find", code);
    }
  }
  return null;
}
