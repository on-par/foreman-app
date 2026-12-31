import type {
  Log,
  ProcessPort,
  Profile,
  ProviderFailure,
} from "@foreman-app/core";
import { type Headers, toFailure } from "./failure";

/**
 * Long, because `gh` may be replacing an expiring login, and stopping it halfway
 * can lose that login (`gh auth status --help`).
 */
const TIMEOUT_MS = 120_000;

export type GhResult =
  | { ok: true; stdout: string }
  | {
      ok: false;
      failure: ProviderFailure;
      /** What GitHub or `gh` said, as returned. Show it, but never log it. */
      refusal: string;
      /** GraphQL can answer in part and still fail. */
      stdout: string;
    };

export interface GhCommand {
  /** Names the command in the log. */
  id: string;
  args: readonly string[];
  stdin?: string;
}

/** Runs `gh` with one profile's login. It answers every expected failure. */
export interface GhRunner {
  run(command: GhCommand): Promise<GhResult>;
}

/** Splits what `gh api --include` prints. Other output has no headers. */
export function splitHeaders(stdout: string): {
  headers: Headers;
  body: string;
} {
  if (!stdout.startsWith("HTTP/")) return { headers: {}, body: stdout };
  const [head = ""] = stdout.split(/\r?\n\r?\n/, 1);
  const headers = head.split(/\r?\n/).flatMap((line) => {
    const colon = line.indexOf(":");
    return colon > 0
      ? [[line.slice(0, colon).toLowerCase(), line.slice(colon + 1).trim()]]
      : [];
  });
  return {
    headers: Object.fromEntries(headers) as Headers,
    body: stdout.slice(head.length).trimStart(),
  };
}

export function createGhRunner(
  process: ProcessPort,
  { hostAccount: { host, configDir } }: Pick<Profile, "hostAccount">,
  log: Log,
): GhRunner {
  // An adopted profile names the default directory, where `gh` looks anyway.
  const env = {
    GH_CONFIG_DIR: configDir,
    GH_HOST: host,
    GH_PROMPT_DISABLED: "1",
  };
  return {
    run: async ({ id, args, stdin }) => {
      const result = await process.run(
        { bin: "gh", args, env, ...(stdin !== undefined && { stdin }) },
        { timeoutMs: TIMEOUT_MS },
      );
      if (result.status !== "exited") {
        log("warn", id, result.status);
        const code =
          result.status === "notInstalled"
            ? "notInstalled"
            : result.status === "timedOut"
              ? "network"
              : "failed";
        return { ok: false, failure: { code }, refusal: "", stdout: "" };
      }
      const { exitCode, stdout, stderr } = result;
      if (exitCode === 0) return { ok: true, stdout };

      const { headers } = splitHeaders(stdout);
      const failure = toFailure(stderr, headers, host);
      const status = /\bHTTP (\d{3})\b/.exec(stderr)?.[1];
      log(
        "warn",
        id,
        `${failure.code}:${status ? `HTTP_${status}` : `EXIT_${exitCode}`}`,
      );
      return { ok: false, failure, refusal: stderr.trim(), stdout };
    },
  };
}
