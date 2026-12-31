import type { Log, ProcessPort, ProviderFailure } from "@foreman-app/core";
import { z } from "zod";
import { errorCode } from "../../shared/log";
import { gh, HOST, isNetworkError } from "./gh";

/**
 * Long, because `gh` may be replacing an expiring login, and stopping it halfway
 * can lose that login (`gh auth status --help`).
 */
const TIMEOUT_MS = 120_000;

export type Login =
  | { status: "connected"; login: string }
  | { status: "expired" | "signedOut" }
  /** `gh` could not tell. The login may well be fine. */
  | { status: "unknown"; failure: ProviderFailure };

const unknown = (code: "notInstalled" | "network" | "failed"): Login => ({
  status: "unknown",
  failure: { code },
});

const authStatus = z.object({
  hosts: z.record(
    z.string(),
    z.array(
      z.object({
        state: z.string(),
        active: z.boolean(),
        login: z.string(),
        error: z.string().optional(),
      }),
    ),
  ),
});

/** Reads what `gh auth status --json hosts` prints. */
export function parseAuthStatus(stdout: string, log: Log): Login {
  let hosts: z.infer<typeof authStatus>["hosts"];
  try {
    ({ hosts } = authStatus.parse(JSON.parse(stdout)));
  } catch (error) {
    log("warn", "gh.status", errorCode(error));
    return unknown("failed");
  }
  const account = hosts[HOST]?.find(({ active }) => active);
  if (!account) return { status: "signedOut" };
  const { state, login, error = "" } = account;
  if (state === "success") return { status: "connected", login };
  if (/^HTTP 401\b/.test(error)) return { status: "expired" };
  return unknown(
    state === "timeout" || isNetworkError(error) ? "network" : "failed",
  );
}

/** Whether the login in `configDir` works, and whose it is. */
export async function checkLogin(
  process: ProcessPort,
  configDir: string,
  log: Log,
): Promise<Login> {
  /** What the command printed, or why there is nothing. */
  const ask = async (id: string, args: readonly string[]) => {
    const result = await process.run(gh(configDir, args), {
      timeoutMs: TIMEOUT_MS,
    });
    if (result.status === "exited" && result.exitCode === 0)
      return result.stdout;
    log(
      "warn",
      id,
      result.status === "exited" ? `EXIT_${result.exitCode}` : result.status,
    );
    if (result.status === "notInstalled") return unknown("notInstalled");
    return unknown(
      result.status === "timedOut" ||
        (result.status === "exited" && isNetworkError(result.stderr))
        ? "network"
        : "failed",
    );
  };

  const status = await ask("gh.status", [
    ...["auth", "status"],
    ...["--hostname", HOST, "--json", "hosts"],
  ]);
  const found =
    typeof status === "string" ? parseAuthStatus(status, log) : status;
  if (found.status !== "connected") {
    log("debug", "gh.status", found.status);
    return found;
  }

  // All config dirs share one keychain. Without a login of its own, `gh` answers
  // with whichever one is there, still under this directory's account name.
  const user = await ask("gh.user", [
    ...["api", "user"],
    ...["--hostname", HOST, "--jq", ".login"],
  ]);
  if (typeof user !== "string") return user;
  if (user.trim().toLowerCase() === found.login.toLowerCase()) return found;
  log("warn", "gh.user", "OTHER_ACCOUNT");
  return { status: "signedOut" };
}
