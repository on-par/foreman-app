import { mkdirSync } from "node:fs";
import { join } from "node:path";
import type { Context } from "../compose";
import type { ChannelOf, Handlers } from "../ipc";
import { openDatabase } from "./database";
import { createJobsRepo } from "./jobs-repo";
import { migrations } from "./migrations";
import { createPrCache } from "./pr-cache";
import { createProfileStore } from "./profiles";
import { createSettings } from "./settings";
import { createUiStateStore } from "./ui-state";

export type StoreArea = ReturnType<typeof register>;

/** Everything the app keeps between launches (ADR 0011). */
export function register({ log, dataDir }: Pick<Context, "log" | "dataDir">) {
  mkdirSync(dataDir, { recursive: true });
  const db = openDatabase(join(dataDir, "foreman.db"), migrations);
  const settings = createSettings(db, log);
  const uiState = createUiStateStore(db, log);

  const handlers: Handlers<ChannelOf<"uiState">> = {
    "uiState:get": uiState.get,
    "uiState:set": uiState.set,
  };
  return {
    handlers,
    profiles: createProfileStore(db, settings, log),
    uiState,
    prCache: createPrCache(db, log),
    settings,
    jobs: createJobsRepo(db, log),
  };
}
