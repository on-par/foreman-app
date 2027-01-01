import {
  type AgentEvent,
  fixPrompt,
  fixTrigger,
  type HarnessAdapter,
  implementPrompt,
  type JobType,
  type Log,
  type ProcessPort,
  type Profile,
  type ProfileId,
  type RepoRef,
  type StopSignal,
} from "@foreman-app/core";
import type { StoredJob } from "../store/jobs-repo";
import { JobProblem, Stopped } from "../workspace/problem";
import type {
  Branch,
  createWorkspaces,
  WorkspaceRequest,
} from "../workspace/workspaces";
import { checkHarness, runAgent, shorten } from "./agent";
import { createJobsGitHub } from "./github";

export type FixJob = StoredJob & { type: "fix" };
export type ImplementJob = StoredJob & { type: "implement" };

const performable: readonly JobType[] = ["fix", "implement"];
export const canPerform = (job: Pick<StoredJob, "type">): boolean =>
  performable.includes(job.type);

export interface JobContext {
  signal: StopSignal;
  /** Adds to the job's log. */
  onEvent: (event: AgentEvent) => void;
}

/**
 * Does the work of one job, and answers with the address of its pull request. It
 * rejects with `JobProblem`, or with `Stopped` when it was cancelled.
 */
export function createPerform({
  process,
  log,
  harnesses,
  findProfile,
  workspaces,
}: {
  process: ProcessPort;
  log: Log;
  harnesses: readonly HarnessAdapter[];
  findProfile: (id: ProfileId) => Promise<Profile | undefined>;
  workspaces: ReturnType<typeof createWorkspaces>;
}) {
  const connect = async (job: StoredJob) => {
    const profile = await findProfile(job.profileId);
    if (!profile)
      throw new JobProblem(
        "The account that started this job is no longer in Foreman.",
        "NO_PROFILE",
      );
    const github = createJobsGitHub(process, profile, log);
    const login = await github.confirmAccount();
    // The profile may have got another account since the job was made.
    if (login.toLowerCase() !== job.login?.toLowerCase())
      throw new JobProblem(
        `This job was started as ${job.login ?? "another account"}, but GitHub now answers as ${login}. Start the job again.`,
        "OTHER_ACCOUNT",
      );
    return { profile, github, login };
  };

  const stopIfCancelled = ({ signal }: JobContext) => {
    if (signal.aborted) throw new Stopped();
  };

  const noAccess = (login: string, { owner, name }: RepoRef) =>
    new JobProblem(
      `${login} may not push to ${owner}/${name}, so the agent did not start.`,
      "MAY_NOT_PUSH",
    );

  /** Everything both kinds of job need before they look at their target. */
  const prepare = async (job: StoredJob, context: JobContext) => {
    const connected = await connect(job);
    const harness = harnesses.find(({ id }) => id === job.harness);
    if (!harness)
      throw new JobProblem(
        "Foreman does not know this agent any more.",
        "NO_HARNESS",
      );
    await checkHarness(harness, connected.profile);
    stopIfCancelled(context);

    const { profile } = connected;
    return {
      ...connected,
      harness,
      open: async (request: Pick<WorkspaceRequest, "start" | "base">) =>
        workspaces.open({
          ...request,
          profile,
          repo: job.target.repo,
          jobId: job.id,
          identity: await connected.github.identity(connected.login),
          signal: context.signal,
        }),
      run: (prompt: string, cwd: string) =>
        runAgent({
          ...{ process, log, harness, profile, prompt, cwd },
          ...context,
        }),
    };
  };

  /** Null from `collect` would otherwise look like a success. */
  const changed = (sha: string | null, name: string, said: string) => {
    if (sha) return sha;
    throw new JobProblem(
      `${name} finished without changing anything.${said ? ` It said: ${shorten(said)}` : ""}`,
      "NO_CHANGE",
    );
  };

  const implement = async (job: ImplementJob, context: JobContext) => {
    const { repo, number } = job.target;
    const { github, harness, login, open, run } = await prepare(job, context);
    const [issue, { canPush, defaultBranch: base }] = await Promise.all([
      github.issue(job.target),
      github.repository(repo),
    ]);
    if (issue.state === "closed")
      throw new JobProblem(`Issue #${number} is closed.`, "CLOSED");
    if (!canPush) throw noAccess(login, repo);
    if (!base)
      throw new JobProblem("This repository is empty.", "EMPTY_REPOSITORY");

    const workspace = await open({ start: { repo, name: base } });
    const said = await run(
      implementPrompt({ key: job.id, notes: job.notes, issue }),
      workspace.dir,
    );
    const sha = changed(
      await workspace.collect(`Solve #${number}: ${issue.title}`),
      harness.name,
      said,
    );

    // The user may have signed out while the agent worked.
    const now = await connect(job);
    stopIfCancelled(context);
    const head = `foreman/issue-${number}-${job.id.slice(0, 8)}`;
    await workspace.push(sha, { repo, name: head });
    return now.github.createPullRequest({
      ...{ repo, head, base },
      title: issue.title,
      body: `Closes #${number}\n\nMade by ${harness.name} in Foreman. Please review it before you merge.\n`,
    });
  };

  const fix = async (job: FixJob, context: JobContext) => {
    const { repo, number } = job.target;
    const { github, harness, login, open, run } = await prepare(job, context);
    const pr = await github.pullRequest(job.target);
    if (pr.state !== "OPEN")
      throw new JobProblem(
        `Pull request #${number} is not open any more.`,
        "CLOSED",
      );
    const { headRepository, headRepositoryOwner } = pr;
    const start: Branch | null = headRepository &&
      headRepositoryOwner && {
        repo: { owner: headRepositoryOwner.login, name: headRepository.name },
        name: pr.headRefName,
      };
    if (!start)
      throw new JobProblem(
        "The fork of this pull request is gone, so nobody can push to it.",
        "NO_FORK",
      );
    const head = await github.repository(start.repo);
    // Work that nobody reviewed does not go there. A fork's own is fine.
    if (!head.isFork && start.name === head.defaultBranch)
      throw new JobProblem(
        `Pull request #${number} comes from ${start.name}, the default branch of ${start.repo.owner}/${start.repo.name}. Foreman does not push an agent's work there, so the agent did not start.`,
        "DEFAULT_BRANCH",
      );
    const canPush =
      head.canPush ||
      // The author of a fork can let maintainers push to its branch.
      (pr.isCrossRepository &&
        pr.maintainerCanModify &&
        (await github.repository(repo)).canPush);
    if (!canPush) throw noAccess(login, start.repo);

    const failed = await github.failedChecks({
      ...{ repo, number, headSha: pr.headRefOid },
    });
    stopIfCancelled(context);
    const workspace = await open({
      start,
      base: { repo, name: pr.baseRefName },
    });
    const hasFailed = failed.checks.length > 0;
    const trigger = fixTrigger({
      mergeState: (await workspace.hasConflict()) ? "conflict" : "clean",
      requiredChecks: hasFailed && failed.required ? "failing" : "none",
      optionalChecks: hasFailed ? "failing" : "none",
    });
    if (!trigger)
      throw new JobProblem(
        `Pull request #${number} has no conflict and no failing check, so there is nothing to fix.`,
        "NOTHING_TO_FIX",
      );
    const conflicts =
      trigger === "mergeConflict" ? await workspace.startMerge() : [];
    const said = await run(
      fixPrompt({
        ...{ key: job.id, notes: job.notes, conflicts },
        pr: { ...pr, number },
        failedChecks: failed.checks,
      }),
      workspace.dir,
    );
    const sha = changed(
      await workspace.collect(`Fix #${number}`),
      harness.name,
      said,
    );

    const now = await connect(job);
    // A push to the branch of a closed PR would create that branch again.
    const latest = await now.github.pullRequest(job.target);
    if (latest.state !== "OPEN")
      throw new JobProblem(
        `Pull request #${number} was closed while the agent worked, so nothing was pushed.`,
        "CLOSED",
      );
    stopIfCancelled(context);
    await workspace.push(sha, start);
    return pr.url;
  };

  return (job: StoredJob, context: JobContext): Promise<string> => {
    switch (job.type) {
      case "implement":
        return implement(job, context);
      case "fix":
        return fix({ ...job, type: job.type }, context);
      case "resolveComments":
      case "codeReview":
        return Promise.reject(
          new JobProblem("Foreman cannot do this job yet.", "NOT_SUPPORTED"),
        );
    }
  };
}
