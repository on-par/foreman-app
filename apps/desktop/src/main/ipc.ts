import type { Log } from "@foreman-app/core";
import {
  type Args,
  type Channel,
  ipcContract,
  type Result,
} from "../shared/ipc";
import { errorCode } from "../shared/log";

interface IpcEvent {
  senderFrame: { url: string } | null;
}

/**
 * Wraps a channel's implementation so it only runs for our own page and only
 * with arguments that match the contract.
 */
export function createIpcHandler<C extends Channel>(
  channel: C,
  isTrustedUrl: (url: string) => boolean,
  run: (...args: Args<C>) => Result<C> | Promise<Result<C>>,
  log: Log,
) {
  const reject = (code: string): never => {
    log("warn", `ipc.${channel}`, code);
    throw new Error(`${channel}: ${code}`);
  };

  return async (event: IpcEvent, ...args: unknown[]): Promise<Result<C>> => {
    if (!event.senderFrame || !isTrustedUrl(event.senderFrame.url)) {
      return reject("UNTRUSTED_SENDER");
    }
    const parsed = ipcContract[channel].args.safeParse(args);
    if (!parsed.success) return reject("INVALID_ARGS");
    try {
      const result = await run(...(parsed.data as Args<C>));
      return ipcContract[channel].result.parse(result) as Result<C>;
    } catch (error) {
      return reject(errorCode(error));
    }
  };
}
