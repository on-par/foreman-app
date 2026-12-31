import type {
  ConnectFailure,
  DeviceCode,
  Log,
  ProcessPort,
  StopSignal,
} from "@foreman-app/core";
import { gh, HOST, isNetworkError } from "./gh";

/** A one-time code works for 15 minutes, and then `gh` gives up by itself. */
const TIMEOUT_MS = 16 * 60_000;

/** Finds the one-time code and its URL in what `gh auth login` prints. */
function createCodeReader(
  onCode: (code: Omit<DeviceCode, "profileId">) => void,
) {
  let userCode: string | undefined;
  let isDone = false;
  return (line: string) => {
    userCode ??= /\b[A-Z0-9]{4}-[A-Z0-9]{4}\b/.exec(line)?.[0];
    const url = /https:\/\/github\.com\/\S+/.exec(line)?.[0];
    if (isDone || !userCode || !url) return;
    isDone = true;
    onCode({ userCode, url });
  };
}

/**
 * Runs `gh`'s own device flow (ADR 0008). `gh` stores the login itself, and the
 * app only ever sees the one-time code. Null when the user has signed in.
 */
export async function signIn(
  process: ProcessPort,
  {
    configDir,
    signal,
    onCode,
  }: {
    configDir: string;
    signal: StopSignal;
    onCode: (code: Omit<DeviceCode, "profileId">) => void;
  },
  log: Log,
): Promise<ConnectFailure | null> {
  let hasCode = false;
  // Without a terminal `gh` prints the code and URL, and asks and opens nothing.
  const result = await process.run(
    gh(configDir, [
      ...["auth", "login"],
      ...["--hostname", HOST, "--web", "--scopes", "workflow"],
    ]),
    {
      signal,
      timeoutMs: TIMEOUT_MS,
      onLine: createCodeReader((code) => {
        hasCode = true;
        onCode(code);
      }),
    },
  );
  if (result.status === "exited" && result.exitCode === 0) return null;
  if (result.status === "cancelled") {
    log("debug", "gh.login", "cancelled");
    return { code: "cancelled" };
  }
  log(
    "warn",
    "gh.login",
    result.status === "exited" ? `EXIT_${result.exitCode}` : result.status,
  );
  if (!hasCode) log("warn", "gh.login", "NO_DEVICE_CODE");
  if (result.status === "notInstalled") return { code: "notInstalled" };
  return {
    code:
      result.status === "exited" && isNetworkError(result.stderr)
        ? "network"
        : "failed",
  };
}
