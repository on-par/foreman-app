import type { HarnessAdapter, Log, ProcessPort } from "@foreman-app/core";
import { createHarnesses } from "@foreman-app/harnesses";
import * as actions from "./actions/register";
import * as cloud from "./cloud/register";
import * as github from "./github/register";
import type { Handlers, Send } from "./ipc";
import * as jobs from "./jobs/register";
import { detectGh, detectHarnesses } from "./process/detect";
import * as profiles from "./profiles/register";
import * as store from "./store/register";

/** What every area gets from the host. */
export interface Host {
  log: Log;
  process: ProcessPort;
  /** The app's own data directory. */
  dataDir: string;
  send: Send;
}

export interface Context extends Host {
  /** Every harness the app supports. */
  harnesses: readonly HarnessAdapter[];
}

/**
 * Builds the app from its areas. Each area owns its folder, and `register`
 * returns its IPC handlers together with whatever the later areas need from it.
 * An area adds to its own return value, so this file stays as it is.
 */
export function compose(host: Host, version: string): Handlers {
  const context: Context = {
    ...host,
    harnesses: createHarnesses(host.process, host.log),
  };
  const { log, process } = context;

  const storeArea = store.register(context);
  const profilesArea = profiles.register({ ...context, store: storeArea });
  const githubArea = github.register({
    ...context,
    store: storeArea,
    profiles: profilesArea,
  });
  const jobsArea = jobs.register({
    ...context,
    store: storeArea,
    profiles: profilesArea,
    github: githubArea,
  });
  const cloudArea = cloud.register(context);
  const actionsArea = actions.register({
    ...context,
    store: storeArea,
    profiles: profilesArea,
    github: githubArea,
    jobs: jobsArea,
    cloud: cloudArea,
  });

  return {
    "app:getVersion": () => version,
    "log:write": log,
    "env:detect": async () => {
      const [all, activeId] = await Promise.all([
        storeArea.profiles.list(),
        storeArea.profiles.activeId(),
      ]);
      const active = all.find(({ id }) => id === activeId);
      const [gh, harnesses] = await Promise.all([
        detectGh(process, log),
        detectHarnesses(context.harnesses, active, log),
      ]);
      return { gh, harnesses };
    },
    ...storeArea.handlers,
    ...profilesArea.handlers,
    ...githubArea.handlers,
    ...jobsArea.handlers,
    ...cloudArea.handlers,
    ...actionsArea.handlers,
  };
}
