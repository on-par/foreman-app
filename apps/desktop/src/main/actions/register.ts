import type { CloudArea } from "../cloud/register";
import type { Context } from "../compose";
import type { GithubArea } from "../github/register";
import type { JobsArea } from "../jobs/register";
import type { ProfilesArea } from "../profiles/register";
import type { StoreArea } from "../store/register";
import { type ChannelOf, type Handlers, notImplemented } from "../ipc";

export type ActionsArea = ReturnType<typeof register>;

/** Stub until its slice lands. */
export function register({
  log,
}: Context & {
  store: StoreArea;
  profiles: ProfilesArea;
  github: GithubArea;
  jobs: JobsArea;
  cloud: CloudArea;
}) {
  log("debug", "actions.register", "NOT_IMPLEMENTED");
  const handlers: Handlers<ChannelOf<"actions">> = {
    "actions:request": notImplemented,
    "actions:confirm": notImplemented,
    "actions:cancel": notImplemented,
  };
  return { handlers };
}
