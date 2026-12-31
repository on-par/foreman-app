import type { ProfileStore, UiStateStore } from "@foreman-app/core";
import type { Context } from "../compose";
import { type ChannelOf, type Handlers, notImplemented } from "../ipc";

export type StoreArea = ReturnType<typeof register>;

/** Stub until the database exists: no profiles, and nothing can be saved. */
export function register({ log }: Context) {
  log("debug", "store.register", "NOT_IMPLEMENTED");
  const handlers: Handlers<ChannelOf<"uiState">> = {
    "uiState:get": notImplemented,
    "uiState:set": notImplemented,
  };
  const profiles: ProfileStore = {
    list: () => Promise.resolve([]),
    activeId: () => Promise.resolve(null),
    mappings: () => Promise.resolve({ repos: {}, owners: {} }),
    save: notImplemented,
    remove: notImplemented,
    setActive: notImplemented,
    setMappings: notImplemented,
  };
  const uiState: UiStateStore = { get: notImplemented, set: notImplemented };
  return { handlers, profiles, uiState };
}
