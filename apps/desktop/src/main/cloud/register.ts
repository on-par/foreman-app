import type { Context } from "../compose";
import { type ChannelOf, type Handlers, notImplemented } from "../ipc";

export type CloudArea = ReturnType<typeof register>;

/** Stub until its slice lands. */
export function register({ log }: Context) {
  log("debug", "cloud.register", "NOT_IMPLEMENTED");
  const handlers: Handlers<ChannelOf<"cloud">> = {
    "cloud:status": notImplemented,
    "cloud:connect": notImplemented,
    "cloud:disconnect": notImplemented,
    "cloud:repositories": notImplemented,
    "cloud:queue": notImplemented,
    "cloud:runs": notImplemented,
  };
  return { handlers };
}
