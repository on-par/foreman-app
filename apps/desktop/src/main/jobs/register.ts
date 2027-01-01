import {
  type ActionRequest,
  type ActionResult,
  hasEnded,
  type JobRequest,
  type JobSummary,
  type ProcessPort,
  type Profile,
  type ProfileId,
  type RepoRef,
  toJobSummary,
} from "@foreman-app/core";
import { errorCode } from "../../shared/log";
import type { Context } from "../compose";
import type { GithubArea } from "../github/register";
import type { ChannelOf, Handlers } from "../ipc";
import type { ProfilesArea } from "../profiles/register";
import type { StoreArea } from "../store/register";
import { JobProblem } from "../workspace/problem";
import { createWorkspaces } from "../workspace/workspaces";
import { createJobsGitHub } from "./github";
import { canPerform, createPerform } from "./perform";
import { createRunner } from "./runner";

export type JobsArea = ReturnType<typeof register>;

type StartJob = Extract<ActionRequest, { action: "startJob" }>;

/** Runs agents in the background, on GitHub's pull requests and issues. */
export function register({
  log,
  process: host,
  dataDir,
  send,
  harnesses,
  store,
  github,
  remoteUrl,
}: Context & {
  store: Pick<StoreArea, "profiles" | "jobs">;
  profiles?: ProfilesArea;
  github: Pick<GithubArea, "findPullRequest" | "refreshNow">;
  /** Where to fetch from and push to. Left out, it is GitHub. */
  remoteUrl?: (profile: Profile, repo: RepoRef) => string;
}) {
  let isClosing = false;
  const process: ProcessPort = {
    run: async (spec, options) => {
      const result = await host.run(spec, options);
      // Nobody cancelled it, so the app is closing and stops all its commands.
      if (result.status === "cancelled" && !options?.signal?.aborted)
        isClosing = true;
      return result;
    },
  };

  const findProfile = async (id: ProfileId) =>
    (await store.profiles.list()).find((profile) => profile.id === id);

  const summaries = async (): Promise<JobSummary[]> => {
    const profiles = await store.profiles.list();
    const all = store.jobs.list();
    const toSummary = (job: (typeof all)[number]) =>
      toJobSummary(
        job,
        profiles.find(({ id }) => id === job.profileId)?.name ??
          job.profileName,
      );
    // The running job and then the queue, and what ended last before the rest.
    return [
      ...all.filter((job) => !hasEnded(job)),
      ...all
        .filter(hasEnded)
        .sort((a, b) => (b.endedAt ?? "").localeCompare(a.endedAt ?? "")),
    ].map(toSummary);
  };
  const announce = () => {
    summaries()
      .then((jobs) => send("jobs:changed", jobs))
      .catch((error: unknown) =>
        log("error", "jobs.changed", errorCode(error)),
      );
  };

  const describe = async (request: JobRequest) => {
    if (!canPerform(request))
      throw new JobProblem("Foreman cannot do this job yet.", "NOT_SUPPORTED");
    const profile = await findProfile(request.profileId);
    if (!profile)
      throw new JobProblem(
        "This account is no longer in Foreman.",
        "NO_PROFILE",
      );
    const { login } = profile.hostAccount;
    // `gh` answers with any login it finds, so an unnamed one proves nothing.
    if (!login)
      throw new JobProblem(
        "This account is signed out of GitHub. Sign in again, then start the job again.",
        "UNKNOWN_ACCOUNT",
      );
    const fromGitHub = createJobsGitHub(process, profile, log);
    const { title } =
      request.type === "implement"
        ? await fromGitHub.issue(request.target)
        : (github.findPullRequest(profile.id, request.target) ??
          (await fromGitHub.pullRequest(request.target)));
    return { title, profileName: profile.name, login };
  };

  const workspaces = createWorkspaces({ process, log, dataDir, remoteUrl });
  const runner = createRunner({
    log,
    repo: store.jobs,
    perform: createPerform({
      process,
      log,
      harnesses,
      findProfile,
      workspaces,
    }),
    cleanUp: ({ id, profileId, target }) =>
      workspaces.close({ profileId, repo: target.repo, jobId: id }),
    describe,
    onChange: announce,
    isClosing: () => isClosing,
    // The row of the PR changed on GitHub.
    onSuccess: ({ profileId }) => {
      github.refreshNow(profileId).catch((error: unknown) => {
        log("warn", "jobs.refresh", errorCode(error));
      });
    },
  });
  runner.start().catch((error: unknown) => {
    log("error", "jobs.start", errorCode(error));
  });

  const handlers: Handlers<ChannelOf<"jobs">> = {
    "jobs:list": summaries,
    "jobs:events": (id, afterSeq) => runner.events(id, afterSeq),
    "jobs:cancel": (id) => runner.cancel(id),
    "jobs:markRead": () => {
      for (const job of store.jobs.list())
        if (job.unread) store.jobs.save({ ...job, unread: false });
      return summaries();
    },
  };

  return {
    handlers,
    /** What the action service calls. Nothing else starts a job (ADR 0005). */
    executors: {
      startJob: async ({ job }: StartJob): Promise<ActionResult> => {
        try {
          await runner.submit(job);
          return { ok: true };
        } catch (error) {
          if (!(error instanceof JobProblem)) throw error;
          log("warn", "job.submit", error.code);
          return {
            ok: false,
            failure: { code: "refused", reason: error.message },
          };
        }
      },
    },
  };
}
