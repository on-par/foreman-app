import { env } from "node:process";
import type { Context } from "../compose";
import type { ChannelOf, Handlers } from "../ipc";
import type { StoreArea } from "../store/register";
import { defaultGhConfigDir } from "./gh";
import { createProfiles } from "./service";

export type ProfilesArea = ReturnType<typeof register>;

export function register({
  log,
  process,
  send,
  dataDir,
  store,
}: Context & { store: StoreArea }) {
  const profiles = createProfiles({
    log,
    process,
    send,
    dataDir,
    store: store.profiles,
    clearCache: store.prCache.clear,
    ghConfigDir: defaultGhConfigDir(env),
  });
  const handlers: Handlers<ChannelOf<"profiles">> = {
    "profiles:list": profiles.list,
    "profiles:create": profiles.create,
    "profiles:setActive": profiles.setActive,
    "profiles:remove": profiles.remove,
    "profiles:connectGitHub": profiles.connectGitHub,
    "profiles:cancelConnect": profiles.cancelConnect,
  };
  return { handlers };
}
