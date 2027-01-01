import type {
  CloudClient,
  CloudOutcome,
  CloudRepo,
  CloudStatus,
  Log,
} from "@foreman-app/core";
import { readQueue, readRepositories, readRuns } from "./answers";
import {
  type InputSchema,
  toolArguments,
  toolList,
  type ToolValues,
} from "./arguments";
import {
  createMcp,
  logCode,
  ownFailure,
  readToolResult,
  withFailures,
} from "./mcp";
import type { Vault } from "./vault";

/** How long the app believes that the key works, and that it does not. */
const ON_MS = 60 * 60_000;
const LOCKED_MS = 5 * 60_000;

/**
 * Starting a run answers only whether it worked. An app that cannot read the
 * new run must not say that the start failed, or the user starts a second one.
 */
export type CloudService = Omit<CloudClient, "startRun"> & {
  startRun: (
    ...args: Parameters<CloudClient["startRun"]>
  ) => Promise<CloudOutcome<null>>;
  status: () => Promise<CloudStatus>;
  /** Stores the key once the service has accepted it. */
  connect: (key: string) => Promise<CloudOutcome<CloudStatus>>;
  disconnect: () => CloudStatus;
};

/** The one place that talks to Foreman Cloud (ADR 0017). */
export function createCloud({
  vault,
  fetch,
  log,
  now,
  onStatus,
}: {
  vault: Vault;
  fetch: typeof globalThis.fetch;
  log: Log;
  now: () => number;
  /** Called with every change of the status. */
  onStatus: (status: CloudStatus) => void;
}): CloudService {
  const mcp = withFailures(createMcp(fetch), log);
  /** Changes with the key, so an answer for an old key changes nothing. */
  let keyVersion = 0;
  let known: { cloudRuns: "on" | "locked"; until: number } | null = null;
  let schemas: Map<string, InputSchema> | null = null;
  let checking: Promise<unknown> | null = null;

  const current = (): CloudStatus => {
    const connected = vault.hasKey();
    return {
      connected,
      cloudRuns: connected && known?.cloudRuns === "on" ? "on" : "locked",
    };
  };
  const learn = (cloudRuns: "on" | "locked") => {
    const before = known?.cloudRuns;
    const lifetime = cloudRuns === "on" ? ON_MS : LOCKED_MS;
    known = { cloudRuns, until: now() + lifetime };
    if (before !== cloudRuns) onStatus(current());
  };
  const changeKey = () => {
    keyVersion++;
    known = null;
    schemas = null;
    checking = null;
  };

  const schemaOf = async (
    key: string,
    tool: string,
  ): Promise<CloudOutcome<InputSchema>> => {
    let found = schemas;
    if (!found) {
      const version = keyVersion;
      const answer = await mcp(key, "tools/list", {});
      if (!answer.ok) return answer;
      const parsed = toolList.safeParse(answer.value).data;
      if (!parsed) return ownFailure("UNEXPECTED_ANSWER");
      found = new Map(
        parsed.tools.map(({ name, inputSchema }) => [name, inputSchema]),
      );
      if (version === keyVersion) schemas = found;
    }
    const schema = found.get(tool);
    return schema ? { ok: true, value: schema } : ownFailure("UNEXPECTED_TOOL");
  };

  const callTool = async (
    key: string,
    tool: string,
    values?: ToolValues,
  ): Promise<CloudOutcome<unknown>> => {
    let args: Record<string, unknown> | null = {};
    if (values) {
      const schema = await schemaOf(key, tool);
      if (!schema.ok) return schema;
      args = toolArguments(schema.value, values);
      if (!args) return ownFailure("UNEXPECTED_TOOL");
    }
    const answer = await mcp(key, "tools/call", {
      name: tool,
      arguments: args,
    });
    return answer.ok ? readToolResult(answer.value) : answer;
  };

  /** One tool call with the stored key. What it shows about the key is kept. */
  const run = async <T>(
    tool: string,
    read: (answer: unknown) => CloudOutcome<T>,
    values?: ToolValues,
  ): Promise<CloudOutcome<T>> => {
    const key = vault.read();
    if (key === null) {
      log("warn", `cloud.${tool}`, "NOT_CONNECTED");
      return ownFailure("NOT_CONNECTED");
    }
    const version = keyVersion;
    const answer = await callTool(key, tool, values);
    const outcome = answer.ok ? read(answer.value) : answer;
    if (!outcome.ok) log("warn", `cloud.${tool}`, logCode(outcome.failure));
    if (version !== keyVersion) return outcome;
    if (outcome.ok) learn("on");
    else if (tool === "list_repositories") learn("locked");
    else void check(); // The refusal may be about this request only.
    return outcome;
  };

  const repositories = (): Promise<CloudOutcome<readonly CloudRepo[]>> =>
    run("list_repositories", readRepositories);
  /** The cheap read that says whether the key works. */
  const check = (): Promise<unknown> => {
    if (checking) return checking;
    const mine = repositories().finally(() => {
      if (checking === mine) checking = null;
    });
    checking = mine;
    return mine;
  };
  const write = (tool: string, values: ToolValues) =>
    run<null>(tool, () => ({ ok: true, value: null }), values);

  return {
    status: async () => {
      if (vault.hasKey() && !(known && now() < known.until)) await check();
      return current();
    },
    connect: async (key) => {
      if (!vault.canStore()) return ownFailure("KEY_NOT_STORED");
      const called = await callTool(key, "list_repositories");
      const answer = called.ok ? readRepositories(called.value) : called;
      if (!answer.ok) {
        log("warn", "cloud.connect", logCode(answer.failure));
        return answer;
      }
      if (!vault.save(key)) return ownFailure("KEY_NOT_STORED");
      changeKey();
      learn("on");
      return { ok: true, value: current() };
    },
    disconnect: () => {
      vault.clear();
      changeKey();
      onStatus(current());
      return current();
    },

    repositories,
    queue: (repo) =>
      run("get_queue", (answer) => readQueue(answer, repo), { repo }),
    runs: async ({ repo, state }) => {
      const answer = await run(
        "list_runs",
        (found) => readRuns(found, repo),
        repo && { repo },
      );
      if (!answer.ok || !state) return answer;
      return {
        ok: true,
        value: answer.value.filter((each) => each.state === state),
      };
    },
    startRun: ({ repo, number }) => write("start_run", { repo, issue: number }),
    stopRun: (runId) => write("stop_run", { runId }),
    addToQueue: ({ repo, number }) =>
      write("add_to_queue", { repo, issue: number }),
    removeFromQueue: ({ repo, number }) =>
      write("remove_from_queue", { repo, issue: number }),
  };
}
