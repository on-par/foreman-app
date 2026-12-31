import type { Context } from "../compose";
import type { GithubArea } from "../github/register";
import type { ProfilesArea } from "../profiles/register";
import type { StoreArea } from "../store/register";
import { type ChannelOf, type Handlers, notImplemented } from "../ipc";

export type JobsArea = ReturnType<typeof register>;

/** Stub until its slice lands. */
export function register({
  log,
}: Context & { store: StoreArea; profiles: ProfilesArea; github: GithubArea }) {
  log("debug", "jobs.register", "NOT_IMPLEMENTED");
  const handlers: Handlers<ChannelOf<"jobs">> = {
    "jobs:list": notImplemented,
    "jobs:events": notImplemented,
    "jobs:cancel": notImplemented,
    "jobs:markRead": notImplemented,
  };
  return { handlers };
}
