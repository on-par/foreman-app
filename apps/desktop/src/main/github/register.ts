import type { Context } from "../compose";
import type { ProfilesArea } from "../profiles/register";
import type { StoreArea } from "../store/register";
import { type ChannelOf, type Handlers, notImplemented } from "../ipc";

export type GithubArea = ReturnType<typeof register>;

/** Stub until its slice lands. */
export function register({
  log,
}: Context & { store: StoreArea; profiles: ProfilesArea }) {
  log("debug", "github.register", "NOT_IMPLEMENTED");
  const handlers: Handlers<ChannelOf<"triage" | "checks" | "issues">> = {
    "triage:get": notImplemented,
    "triage:refresh": notImplemented,
    "triage:setAutoRefresh": notImplemented,
    "checks:list": notImplemented,
    "checks:runs": notImplemented,
    "issues:list": notImplemented,
    "issues:get": notImplemented,
  };
  return { handlers };
}
