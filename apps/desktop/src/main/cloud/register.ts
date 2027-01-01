import { join } from "node:path";
import type { ActionResult, CloudOutcome } from "@foreman-app/core";
import { safeStorage } from "electron";
import type { Executors } from "../actions/executor";
import type { CloudActionId } from "../actions/service";
import type { Context } from "../compose";
import type { ChannelOf, Handlers } from "../ipc";
import { createCloud } from "./service";
import { createVault } from "./vault";

export type CloudArea = ReturnType<typeof register>;

/** The service's own words and status, with nothing added (ADR 0017). */
async function toResult(
  work: Promise<CloudOutcome<null>>,
): Promise<ActionResult> {
  const outcome = await work;
  if (outcome.ok) return { ok: true };
  const { status, message } = outcome.failure;
  const reason = status === null ? message : `${message} (${status})`;
  return { ok: false, failure: { code: "refused", reason } };
}

/** The port's lists are read-only, and the IPC contract's are not. */
async function toMutable<T>(
  work: Promise<CloudOutcome<readonly T[]>>,
): Promise<CloudOutcome<T[]>> {
  const outcome = await work;
  return outcome.ok ? { ok: true, value: [...outcome.value] } : outcome;
}

/** Foreman Cloud, through its public MCP endpoint. */
export function register({
  log,
  dataDir,
  send,
}: Pick<Context, "log" | "dataDir" | "send">) {
  const cloud = createCloud({
    vault: createVault(join(dataDir, "cloud", "session.bin"), safeStorage, log),
    fetch: globalThis.fetch,
    log,
    now: Date.now,
    onStatus: (status) => send("cloud:changed", status),
  });
  const handlers: Handlers<ChannelOf<"cloud">> = {
    "cloud:status": cloud.status,
    "cloud:connect": cloud.connect,
    "cloud:disconnect": cloud.disconnect,
    "cloud:repositories": () => toMutable(cloud.repositories()),
    "cloud:queue": cloud.queue,
    "cloud:runs": (filter) => toMutable(cloud.runs(filter)),
  };
  const executors: Executors<CloudActionId> = {
    startCloudRun: ({ issue }) => toResult(cloud.startRun(issue)),
    stopCloudRun: ({ runId }) => toResult(cloud.stopRun(runId)),
    addToCloudQueue: ({ issue }) => toResult(cloud.addToQueue(issue)),
    removeFromCloudQueue: ({ issue }) => toResult(cloud.removeFromQueue(issue)),
  };
  return { handlers, executors };
}
