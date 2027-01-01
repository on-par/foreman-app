import {
  type FailedCheck,
  type IssueDetail,
  type IssueRef,
  type Log,
  type ProcessPort,
  type Profile,
  ProviderError,
  type ProviderFailure,
  type PrRef,
  type RepoRef,
} from "@foreman-app/core";
import {
  createCiProvider,
  createGhRunner,
  createTrackerProvider,
} from "@foreman-app/providers";
import { z } from "zod";
import { errorCode } from "../../shared/log";
import { checkLogin } from "../profiles/login";
import { JobProblem } from "../workspace/problem";
import { type Identity, slug } from "../workspace/workspaces";
import { shorten } from "./agent";

const TIMEOUT_MS = 120_000;
/** One workflow run holds every job that failed in it. */
const MAX_LOGS = 5;

const repository = z.object({
  viewerPermission: z.string(),
  isFork: z.boolean(),
  defaultBranchRef: z.object({ name: z.string() }).nullable(),
});
const pullRequest = z.object({
  title: z.string(),
  body: z.string(),
  url: z.string(),
  state: z.enum(["OPEN", "CLOSED", "MERGED"]),
  headRefName: z.string(),
  headRefOid: z.string(),
  baseRefName: z.string(),
  isCrossRepository: z.boolean(),
  maintainerCanModify: z.boolean(),
  headRepository: z.object({ name: z.string() }).nullable(),
  headRepositoryOwner: z.object({ login: z.string() }).nullable(),
});
export type PullRequest = z.infer<typeof pullRequest>;

function failureProblem(failure: ProviderFailure, what: string): JobProblem {
  const texts: Record<ProviderFailure["code"], string> = {
    notInstalled: "The GitHub CLI (gh) is not installed.",
    notLoggedIn:
      "This account is signed out of GitHub. Sign in again, then start the job again.",
    network:
      "Foreman could not reach GitHub. Check your connection, then start the job again.",
    ssoRequired:
      "The organization asks you to authorize your GitHub login for its single sign-on. Do that, then start the job again.",
    rateLimited:
      "GitHub allows no more requests for now. Start the job again later.",
    failed: `GitHub did not return ${what}. It may be gone, or your login has no access.`,
  };
  return new JobProblem(texts[failure.code], `GITHUB_${failure.code}`);
}

/** What jobs ask GitHub, always with the profile they are pinned to. */
export function createJobsGitHub(
  process: ProcessPort,
  profile: Profile,
  log: Log,
) {
  const runner = createGhRunner(process, profile, log);
  const { host, configDir, login } = profile.hostAccount;

  const read = async <T>(
    id: string,
    what: string,
    args: readonly string[],
    schema: z.ZodType<T>,
  ): Promise<T> => {
    const result = await runner.run({ id, args });
    if (!result.ok) throw failureProblem(result.failure, what);
    try {
      return schema.parse(JSON.parse(result.stdout));
    } catch (error) {
      log("warn", id, errorCode(error));
      throw failureProblem({ code: "failed" }, what);
    }
  };
  const ask = async <T>(what: string, work: Promise<T>): Promise<T> => {
    try {
      return await work;
    } catch (error) {
      if (error instanceof ProviderError)
        throw failureProblem(error.failure, what);
      throw error;
    }
  };

  return {
    /**
     * Rejects unless `gh` answers as the account of this profile. All logins
     * share one keychain, so `gh` may answer as another one (ADR 0009).
     */
    confirmAccount: async (): Promise<string> => {
      const found = await checkLogin(process, configDir, log);
      if (found.status === "unknown")
        throw failureProblem(found.failure, "your account");
      if (
        found.status !== "connected" ||
        (login && found.login.toLowerCase() !== login.toLowerCase())
      )
        throw failureProblem({ code: "notLoggedIn" }, "your account");
      return found.login;
    },

    /** The user's own git identity, or else the account's private address. */
    identity: async (account: string): Promise<Identity> => {
      const setting = async (key: string) => {
        const result = await process.run(
          {
            bin: "git",
            args: ["config", "--global", "--includes", "--get", key],
          },
          { timeoutMs: TIMEOUT_MS },
        );
        return result.status === "exited" && result.exitCode === 0
          ? result.stdout.trim()
          : "";
      };
      const [name, email] = await Promise.all([
        setting("user.name"),
        setting("user.email"),
      ]);
      if (name && email) return { name, email };
      log("debug", "job.identity", "USING_ACCOUNT");
      const { id } = await read(
        "job.user",
        "your account",
        ["api", "--hostname", host, "user"],
        z.object({ id: z.number() }),
      );
      return {
        name: account,
        email: `${id}+${account}@users.noreply.${host}`,
      };
    },

    repository: async (repo: RepoRef) => {
      const { viewerPermission, isFork, defaultBranchRef } = await read(
        "job.repository",
        `repository ${slug(repo)}`,
        [
          ...["repo", "view", slug(repo)],
          ...["--json", "viewerPermission,isFork,defaultBranchRef"],
        ],
        repository,
      );
      return {
        canPush: ["ADMIN", "MAINTAIN", "WRITE"].includes(viewerPermission),
        isFork,
        /** Null in an empty repository. */
        defaultBranch: defaultBranchRef?.name || null,
      };
    },

    pullRequest: ({
      repo,
      number,
    }: Pick<PrRef, "repo" | "number">): Promise<PullRequest> =>
      read(
        "job.pullRequest",
        `pull request #${number}`,
        [
          ...["pr", "view", String(number), "--repo", slug(repo)],
          ...["--json", Object.keys(pullRequest.shape).join(",")],
        ],
        pullRequest,
      ),

    issue: (ref: IssueRef): Promise<IssueDetail> =>
      ask(
        `issue #${ref.number}`,
        createTrackerProvider(runner, profile, log).getIssue(ref),
      ),

    /** The checks that fail, with the output of their failed steps. */
    failedChecks: async (
      pr: PrRef,
    ): Promise<{ required: boolean; checks: FailedCheck[] }> => {
      const all = await ask(
        "the checks",
        createCiProvider(runner, profile, log).listChecks(pr),
      );
      // A cancelled check holds the pull request back too.
      const failing = all.filter(
        ({ state }) => state === "failing" || state === "cancelled",
      );
      const runIds = [
        ...new Set(failing.flatMap(({ workflow }) => workflow?.runId ?? [])),
      ].slice(0, MAX_LOGS);
      const logs = await Promise.all(
        runIds.map(async (runId): Promise<FailedCheck> => {
          const names = failing
            .filter(({ workflow }) => workflow?.runId === runId)
            .map(({ name }) => name);
          const result = await runner.run({
            id: "job.checkLog",
            args: [
              ...["run", "view", runId, "--repo", slug(pr.repo)],
              "--log-failed",
            ],
          });
          return {
            name: names.join(", "),
            log: (result.ok && result.stdout.trim()) || null,
          };
        }),
      );
      const others = failing
        .filter(({ workflow }) => !workflow || !runIds.includes(workflow.runId))
        .map(({ name }) => ({ name, log: null }));
      return {
        required: failing.some(({ isRequired }) => isRequired),
        checks: [...logs, ...others],
      };
    },

    /** Opens a pull request, and answers with its address. */
    createPullRequest: async ({
      repo,
      head,
      base,
      title,
      body,
    }: {
      repo: RepoRef;
      head: string;
      base: string;
      title: string;
      body: string;
    }): Promise<string> => {
      const result = await runner.run({
        id: "job.createPullRequest",
        args: [
          ...["pr", "create", "--repo", slug(repo), `--head=${head}`],
          ...[`--base=${base}`, `--title=${title}`, "--body-file", "-"],
        ],
        stdin: body,
      });
      const url = result.ok
        ? /^https:\/\/\S+\/pull\/\d+$/m.exec(result.stdout)?.[0]
        : undefined;
      if (url) return url;
      if (result.ok) log("warn", "job.createPullRequest", "NO_ADDRESS");
      const reason = result.ok ? "" : shorten(result.refusal);
      throw new JobProblem(
        `The work is pushed to branch ${head}, but GitHub did not open a pull request${reason ? `: ${reason}` : "."}`,
        "NO_PULL_REQUEST",
      );
    },
  };
}

export type JobsGitHub = ReturnType<typeof createJobsGitHub>;
