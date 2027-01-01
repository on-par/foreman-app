import { createGhRunner, createGitHubActions } from "@foreman-app/providers";
import type { CloudArea } from "../cloud/register";
import type { Context } from "../compose";
import type { GithubArea } from "../github/register";
import type { ChannelOf, Handlers } from "../ipc";
import type { JobsArea } from "../jobs/register";
import type { ProfilesArea } from "../profiles/register";
import type { StoreArea } from "../store/register";
import type { Executors } from "./executor";
import { type CloudActionId, createActions } from "./service";

export type ActionsArea = ReturnType<typeof register>;

/** Everything the user can change, behind one service (ADR 0005). */
export function register({
  log,
  process,
  store,
  github,
  jobs,
  cloud,
}: Context & {
  store: StoreArea;
  profiles: ProfilesArea;
  github: GithubArea;
  jobs: JobsArea & { executors?: Executors<"startJob"> };
  cloud: CloudArea & { executors?: Executors<CloudActionId> };
}) {
  const actions = createActions({
    log,
    profiles: store.profiles,
    github,
    createGitHub: (profile) =>
      createGitHubActions(createGhRunner(process, profile, log), profile, log),
    jobs: jobs.executors,
    cloud: cloud.executors,
  });
  const handlers: Handlers<ChannelOf<"actions">> = {
    "actions:request": (request) => actions.request(request, "click"),
    "actions:confirm": actions.confirm,
    "actions:cancel": actions.cancel,
  };
  return { handlers };
}
