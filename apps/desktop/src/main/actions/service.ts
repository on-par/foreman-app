import { randomUUID } from "node:crypto";
import {
  type ActionFailure,
  type ActionRequest,
  type ActionResult,
  type Actor,
  authorize,
  type ConfirmationSummary,
  createConfirmations,
  type Log,
  type Outcome,
  type Profile,
  type ProfileStore,
} from "@foreman-app/core";
import type {
  GitHubActionRequest,
  GitHubActions,
} from "@foreman-app/providers";
import type { Result } from "../../shared/ipc";
import { errorCode } from "../../shared/log";
import type { GithubArea } from "../github/register";
import type { ActionContext, Executor, Executors } from "./executor";

export type CloudActionId =
  "startCloudRun" | "stopCloudRun" | "addToCloudQueue" | "removeFromCloudQueue";

export interface ActionsOptions {
  log: Log;
  profiles: Pick<ProfileStore, "list">;
  github: Pick<GithubArea, "refreshNow" | "findPullRequest">;
  /** Writes to GitHub as this profile. */
  createGitHub: (profile: Profile) => GitHubActions;
  /** What the other areas perform. An empty slot is an action the app has not got. */
  jobs?: Executors<"startJob">;
  cloud?: Executors<CloudActionId>;
}

/** What one action does, once its caller is allowed to ask for it. */
interface Plan {
  title(): Promise<Outcome<string | null, ActionFailure>>;
  run(): Promise<ActionResult>;
}

const failed = (code: "failed" | "notPermitted" = "failed") => ({
  ok: false as const,
  failure: { code },
});

function toSummary(
  request: ActionRequest,
  title: string | null,
): ConfirmationSummary {
  const target = (): ConfirmationSummary["target"] => {
    if ("pr" in request) return request.pr;
    if ("target" in request) return request.target;
    if ("issue" in request) return request.issue;
    return "job" in request ? request.job.target : null;
  };
  const found = target();
  return {
    action: request.action,
    target: found && { repo: found.repo, number: found.number },
    title,
    headSha: "pr" in request ? request.pr.headSha : null,
    body: "body" in request ? request.body : null,
  };
}

/** The one place where actions are authorised and run (ADR 0005, 0016). */
export function createActions({
  log,
  profiles,
  github,
  createGitHub,
  jobs,
  cloud,
}: ActionsOptions) {
  const slots: Executors = { ...jobs, ...cloud };
  const confirmations = createConfirmations<{
    request: ActionRequest;
    actor: Actor;
  }>(randomUUID, Date.now);

  const onGitHub = (request: GitHubActionRequest, profile: Profile): Plan => {
    const actions = createGitHub(profile);
    const latestRun = () =>
      "pr" in request
        ? github.findPullRequest(profile.id, request.pr)?.latestRun
        : null;
    /** After the answer, so the list that it starts to load is a newer one. */
    const refreshSoon = () =>
      setImmediate(() => {
        Promise.resolve(github.refreshNow(profile.id)).catch(
          (error: unknown) => {
            log("warn", "actions.refresh", errorCode(error));
          },
        );
      });
    return {
      title: async () => {
        const checked = await actions.check(request, latestRun());
        return checked.ok ? { ok: true, value: checked.value.title } : checked;
      },
      run: async () => {
        const result = await actions.perform(request, latestRun());
        if (result.ok) refreshSoon();
        return result;
      },
    };
  };

  /** Null when nothing can perform it. */
  const plan = async (
    request: ActionRequest,
    actor: Actor,
  ): Promise<Plan | null> => {
    const id = `action.${request.action}`;
    const profileId =
      "profileId" in request
        ? request.profileId
        : request.action === "startJob"
          ? request.job.profileId
          : null;
    const profile =
      (await profiles.list()).find((each) => each.id === profileId) ?? null;
    if (profileId !== null && !profile) {
      log("warn", id, "NO_PROFILE");
      return null;
    }
    if ("profileId" in request) return profile && onGitHub(request, profile);

    // Each slot takes the request of its own action.
    const executor = slots[request.action] as Executor | undefined;
    if (!executor) {
      log("warn", id, "NOT_AVAILABLE");
      return null;
    }
    const context: ActionContext = { actor, profile };
    return {
      title: async () => ({
        ok: true,
        value: (await executor.title?.(request, context)) ?? null,
      }),
      run: () => executor(request, context),
    };
  };

  return {
    /** Runs the action, or says what the user has to confirm first. */
    request: async (
      request: ActionRequest,
      actor: Actor,
    ): Promise<Result<"actions:request">> => {
      const authorization = authorize(request.action, actor);
      if (authorization === "refused") {
        log("warn", `action.${request.action}`, "ACTOR_REFUSED");
        return { status: "done", result: failed("notPermitted") };
      }
      const planned = await plan(request, actor);
      if (!planned) return { status: "done", result: failed() };
      if (authorization === "run")
        return { status: "done", result: await planned.run() };

      const title = await planned.title();
      if (!title.ok) return { status: "done", result: title };
      return {
        status: "confirm",
        confirmationId: confirmations.add({ request, actor }),
        summary: toSummary(request, title.value),
      };
    },

    /** Runs exactly what was asked for, once, after checking all of it again. */
    confirm: async (id: string): Promise<ActionResult> => {
      const confirmed = confirmations.take(id);
      if (!confirmed) {
        log("warn", "actions.confirm", "NOT_WAITING");
        return failed();
      }
      const planned = await plan(confirmed.request, confirmed.actor);
      return planned ? planned.run() : failed();
    },

    cancel: confirmations.cancel,
  };
}
