import type { Context } from "../compose";
import type { StoreArea } from "../store/register";
import { type ChannelOf, type Handlers, notImplemented } from "../ipc";

export type ProfilesArea = ReturnType<typeof register>;

/** Stub until its slice lands. */
export function register({ log }: Context & { store: StoreArea }) {
  log("debug", "profiles.register", "NOT_IMPLEMENTED");
  const handlers: Handlers<ChannelOf<"profiles">> = {
    "profiles:list": notImplemented,
    "profiles:create": notImplemented,
    "profiles:setActive": notImplemented,
    "profiles:remove": notImplemented,
    "profiles:connectGitHub": notImplemented,
    "profiles:cancelConnect": notImplemented,
  };
  return { handlers };
}
