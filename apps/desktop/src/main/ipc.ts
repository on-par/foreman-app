import type { Log } from "@foreman-app/core";
import {
  type Args,
  type Channel,
  type EventName,
  type EventPayload,
  ipcContract,
  ipcEvents,
  type Result,
} from "../shared/ipc";
import { errorCode } from "../shared/log";

/** What one channel does, once its caller and arguments are checked. */
export type Handler<C extends Channel> = (
  ...args: Args<C>
) => Result<C> | Promise<Result<C>>;

/** The channels of one area, such as `ChannelOf<"jobs">`. */
export type ChannelOf<Area extends string> = Extract<
  Channel,
  `${Area}:${string}`
>;

/** One handler for each channel, so a forgotten one does not compile. */
export type Handlers<C extends Channel = Channel> = { [K in C]: Handler<K> };

/** For a channel whose slice is not built yet. */
export function notImplemented(): never {
  throw Object.assign(new Error("Not implemented"), {
    code: "NOT_IMPLEMENTED",
  });
}

export type Send = <E extends EventName>(
  event: E,
  payload: EventPayload<E>,
) => void;

/** Sends events that match the contract. One that does not is a bug, and stays here. */
export function createSend(
  deliver: (event: EventName, payload: unknown) => void,
  log: Log,
): Send {
  return (event, payload) => {
    const parsed = ipcEvents[event].safeParse(payload);
    if (parsed.success) deliver(event, parsed.data);
    else log("error", `ipc.${event}`, "INVALID_PAYLOAD");
  };
}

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
  run: Handler<C>,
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
