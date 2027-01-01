import type {
  HarnessAdapter,
  HarnessStatus,
  Log,
  ProcessPort,
  Profile,
  ToolStatus,
} from "@foreman-app/core";
import { errorCode } from "../../shared/log";

const TIMEOUT_MS = 10_000;

/** Whether `gh` works here (ADR 0008). The app shows the hint and never runs it. */
export async function detectGh(
  process: ProcessPort,
  log: Log,
): Promise<ToolStatus> {
  const result = await process.run(
    { bin: "gh", args: ["--version"] },
    { timeoutMs: TIMEOUT_MS },
  );
  if (result.status === "exited" && result.exitCode === 0) {
    const version = /^gh version (\S+)/.exec(result.stdout)?.[1] ?? null;
    return { installed: true, version };
  }
  log(
    "warn",
    "env.gh",
    result.status === "exited" ? `EXIT_${result.exitCode}` : result.status,
  );
  return {
    installed: false,
    install: { command: "brew install gh", docsUrl: "https://cli.github.com" },
  };
}

/** The state of each harness for the profile's logins. A broken adapter is left out. */
export async function detectHarnesses(
  harnesses: readonly HarnessAdapter[],
  profile: Profile | undefined,
  log: Log,
): Promise<HarnessStatus[]> {
  const found = await Promise.all(
    harnesses.map(async (harness) => {
      const { id, name } = harness;
      try {
        const login = profile?.harnessLogins[id] ?? null;
        return [{ ...(await harness.detect(login)), id, name }];
      } catch (error) {
        log("warn", `env.${id}`, errorCode(error));
        return [];
      }
    }),
  );
  return found.flat();
}
