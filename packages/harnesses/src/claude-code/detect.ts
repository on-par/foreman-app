import type {
  HarnessDetection,
  HarnessLogin,
  Log,
  ProcessPort,
  ProcessResult,
} from "@foreman-app/core";
import { loginEnv } from "./command";

const TIMEOUT_MS = 10_000;

const failureCode = (result: ProcessResult): string => {
  if (result.status === "exited") return `EXIT_${result.exitCode}`;
  return result.status === "failed" ? result.code : result.status;
};

/** Asks the CLI itself, and reads none of its files. */
export async function detectClaude(
  process: ProcessPort,
  log: Log,
  user: string,
  login: HarnessLogin | null,
): Promise<HarnessDetection> {
  const run = (...args: string[]) =>
    process.run(
      { bin: "claude", args, env: loginEnv(user, login) },
      { timeoutMs: TIMEOUT_MS },
    );
  const [version, status] = await Promise.all([
    run("--version"),
    run("auth", "status"),
  ]);
  if (version.status === "notInstalled")
    return {
      installed: false,
      install: {
        command: "curl -fsSL https://claude.ai/install.sh | bash",
        docsUrl: "https://code.claude.com/docs/en/setup",
      },
    };

  const found =
    version.status === "exited"
      ? /^\d+\.\d+\.\d+\S*/.exec(version.stdout)?.[0]
      : undefined;
  if (!found) log("warn", "claude.version", failureCode(version));

  // Documented: 0 is signed in and 1 is not.
  const exitCode = status.status === "exited" ? status.exitCode : null;
  if (exitCode === 0 || exitCode === 1)
    return { installed: true, version: found, signedIn: exitCode === 0 };
  log("warn", "claude.status", failureCode(status));
  return { installed: true, version: found, signedIn: "unknown" };
}
