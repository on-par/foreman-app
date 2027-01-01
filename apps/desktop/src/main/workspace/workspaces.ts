import { mkdir, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type {
  Log,
  ProcessPort,
  Profile,
  RepoRef,
  StopSignal,
} from "@foreman-app/core";
import { errorCode } from "../../shared/log";
import { gh } from "../profiles/gh";
import { createGit, NETWORK_MS } from "./git";
import { JobProblem } from "./problem";

/** A branch on GitHub. */
export interface Branch {
  repo: RepoRef;
  name: string;
}

/** Who the commits are from. */
export interface Identity {
  name: string;
  email: string;
}

export interface WorkspaceRequest {
  profile: Profile;
  /** Where the PR or issue is. Its clone is kept for the next job. */
  repo: RepoRef;
  jobId: string;
  /** The work goes on from here. */
  start: Branch;
  /** Only to see and solve conflicts with it. */
  base?: Branch;
  identity: Identity;
  signal: StopSignal;
}

export type Workspace = Awaited<
  ReturnType<ReturnType<typeof createWorkspaces>["open"]>
>;

/** The agent's branch. It exists only in its own checkout. */
const WORK_BRANCH = "foreman/work";
const GITLINK = "160000";

const refName = (jobId: string, name: string) =>
  `refs/foreman/${jobId}/${name}`;
const indexFile = (clone: string, jobId: string) =>
  join(clone, `index-${jobId}`);

const isName = (name: string) => /^(?!\.{1,2}$)[\w.-]{1,100}$/.test(name);

/** What git forbids in a branch, and what has a meaning in a refspec. */
// eslint-disable-next-line no-control-regex
const badBranch = /^[-/]|[\x00-\x20\x7f~^:?*[\\]|\.\.|@\{|\/$/;

/** Names come from GitHub. They become paths and arguments, so check them again. */
function checkNames({ repo, name }: Branch) {
  if (!isName(repo.owner) || !isName(repo.name) || badBranch.test(name))
    throw new JobProblem(
      "Foreman cannot work with the name of this repository or branch.",
      "BAD_NAME",
    );
}

export const slug = ({ owner, name }: RepoRef) => `${owner}/${name}`;

/** Git separates names with this where a newline could be part of one. */
const split = (text: string) => text.split("\0").filter(Boolean);

/** What the last lines of git's output say about a remote that said no. */
function remoteProblem(
  { stdout, stderr }: { stdout: string; stderr: string },
  { repo, name }: Branch,
): JobProblem {
  const text = `${stdout}\n${stderr}`;
  if (/\[rejected\]/.test(text))
    return new JobProblem(
      `Branch ${name} got new commits while the agent worked, so nothing was pushed. Start the job again.`,
      "PUSH_REJECTED",
    );
  if (/without [`'"]?workflow[`'"]? scope/.test(text))
    return new JobProblem(
      "GitHub refused the push, because your login may not change workflow files. Sign in again with the workflow permission, then start the job again.",
      "NO_WORKFLOW_SCOPE",
    );
  const reason = /\[remote rejected\] \((.{1,200})\)/.exec(text)?.[1];
  if (reason)
    return new JobProblem(
      `GitHub refused the push: ${reason}.`,
      "PUSH_REFUSED",
    );
  if (/not found|\b40[134]\b|could not read|Authentication failed/i.test(text))
    return new JobProblem(
      `Your GitHub login has no access to ${slug(repo)}, or the branch is gone.`,
      "NO_ACCESS",
    );
  if (/couldn't find remote ref/i.test(text))
    return new JobProblem(
      `Branch ${name} does not exist on GitHub any more.`,
      "NO_BRANCH",
    );
  return new JobProblem(
    "Foreman could not reach GitHub. Check your connection, then start the job again.",
    "NETWORK",
  );
}

/**
 * The repositories and checkouts that jobs work in, all in the app's own data
 * directory. The app keeps one clone of each repository, and every job gets a
 * checkout that borrows its objects.
 *
 * The checkout has a git directory of its own, because the agent can write to
 * the one it works with. So the app never trusts that directory: it reads the
 * agent's commits from it as from a stranger's repository, and runs every other
 * command on its own clone.
 */
export function createWorkspaces({
  process,
  log,
  dataDir,
  remoteUrl = ({ hostAccount: { host } }, repo) =>
    `https://${host}/${slug(repo)}.git`,
}: {
  process: ProcessPort;
  log: Log;
  dataDir: string;
  remoteUrl?: (profile: Profile, repo: RepoRef) => string;
}) {
  const git = createGit(process, log);
  const root = (profileId: string) => join(dataDir, "workspaces", profileId);
  const cloneDir = (profileId: string, { owner, name }: RepoRef) =>
    join(root(profileId), owner, `${name}.git`);
  const runDir = (profileId: string, jobId: string) =>
    join(root(profileId), "runs", jobId);

  const removeRun = async (profileId: string, jobId: string) => {
    try {
      await rm(runDir(profileId, jobId), {
        recursive: true,
        force: true,
        maxRetries: 3,
      });
    } catch (error) {
      log("warn", "workspace.remove", errorCode(error));
    }
  };

  /** Removes what a job leaves: its checkout, and its refs in the clone. */
  const close = async ({
    profileId,
    repo,
    jobId,
  }: {
    profileId: string;
    repo: RepoRef;
    jobId: string;
  }): Promise<void> => {
    await removeRun(profileId, jobId);
    const clone = cloneDir(profileId, repo);
    try {
      await rm(indexFile(clone, jobId), { force: true });
      for (const name of ["start", "base", "work"])
        await git.attempt({
          id: "git.cleanUp",
          args: ["--git-dir", clone, "update-ref", "-d", refName(jobId, name)],
        });
    } catch (error) {
      log("warn", "workspace.close", errorCode(error));
    }
  };

  const open = async ({
    profile,
    repo,
    jobId,
    start,
    base,
    identity,
    signal,
  }: WorkspaceRequest) => {
    checkNames(start);
    checkNames({ repo, name: base?.name ?? start.name });

    const { host, configDir } = profile.hostAccount;
    const clone = cloneDir(profile.id, repo);
    const dir = runDir(profile.id, jobId);
    const ref = (name: string) => refName(jobId, name);
    const own = ["--git-dir", clone];
    const from = [
      ...["-c", `user.name=${identity.name}`],
      ...["-c", `user.email=${identity.email}`],
    ];
    /** Lets git ask `gh` for the profile's login, for this one command. */
    const login = [
      ...["-c", "credential.helper="],
      ...["-c", `credential.https://${host}.helper=!gh auth git-credential`],
    ];
    const loginEnv = gh(configDir, []).env;

    const fetch = async (branch: Branch, name: string): Promise<string> => {
      const id = "git.fetch";
      const result = await git.attempt({
        id,
        args: [
          ...[...own, ...login, "fetch", "--quiet", "--no-tags"],
          ...["--no-write-fetch-head", "--", remoteUrl(profile, branch.repo)],
          `+refs/heads/${branch.name}:${ref(name)}`,
        ],
        env: loginEnv,
        signal,
        timeoutMs: NETWORK_MS,
      });
      if (result.exitCode !== 0) throw remoteProblem(result, branch);
      return resolve(ref(name));
    };
    const resolve = async (name: string) =>
      (
        await git.run({
          id: "git.revParse",
          args: [...own, "rev-parse", "--verify", `${name}^{commit}`],
        })
      ).trim();
    const isAncestor = async (older: string, newer: string) => {
      const { exitCode } = await git.attempt({
        id: "git.isAncestor",
        args: [...own, "merge-base", "--is-ancestor", older, newer],
      });
      return exitCode === 0;
    };

    await mkdir(clone, { recursive: true });
    await git.run({
      id: "git.init",
      args: ["init", "--quiet", "--bare", "--template=", "--", clone],
    });
    const startSha = await fetch(start, "start");
    const baseSha = base && (await fetch(base, "base"));

    await removeRun(profile.id, jobId);
    await mkdir(dir, { recursive: true });
    // Git runs in there only until the agent starts.
    for (const args of [
      ["init", "--quiet", "--template="],
      ["config", "user.name", identity.name],
      ["config", "user.email", identity.email],
    ])
      await git.run({ id: "git.checkout", args, cwd: dir, signal });
    const info = join(dir, ".git", "objects", "info");
    await mkdir(info, { recursive: true });
    await writeFile(join(info, "alternates"), `${join(clone, "objects")}\n`);
    await git.run({
      id: "git.checkout",
      args: ["checkout", "--quiet", "-b", WORK_BRANCH, startSha, "--"],
      cwd: dir,
      signal,
    });

    let conflicts: string[] = [];
    /** Whether a file that had a conflict still has its marks. */
    const hasMarks = async (sha: string) => {
      const { exitCode } = await git.attempt({
        id: "git.marks",
        args: [
          ...["--literal-pathspecs", ...own, "grep", "-I", "--quiet"],
          ...["-e", "^<<<<<<< ", "-e", "^>>>>>>> ", sha, "--", ...conflicts],
        ],
      });
      return exitCode !== 1; // 1 means that there are none.
    };

    return {
      dir,
      startSha,

      /** Whether the base branch conflicts with the work. */
      hasConflict: async (): Promise<boolean> => {
        if (!baseSha) return false;
        const { exitCode } = await git.attempt({
          id: "git.mergeTree",
          args: [
            ...[...own, "merge-tree", "--write-tree"],
            ...[startSha, baseSha],
          ],
          signal,
        });
        if (exitCode === 0 || exitCode === 1) return exitCode === 1;
        throw new JobProblem(
          "Git could not compare the branch with its base branch. Foreman needs Git 2.38 or later.",
          `EXIT_${exitCode}`,
        );
      },

      /** Starts a normal merge of the base branch, and leaves its conflicts. */
      startMerge: async (): Promise<readonly string[]> => {
        if (!base || !baseSha) return [];
        const message = `Merge branch '${base.name}' into ${start.name}`;
        // It fails on a conflict, which is why the agent is here.
        await git.attempt({
          id: "git.merge",
          args: ["merge", "--no-ff", "-m", message, baseSha],
          cwd: dir,
          signal,
        });
        conflicts = split(
          await git.run({
            id: "git.conflicts",
            args: ["diff", "--name-only", "--diff-filter=U", "-z"],
            cwd: dir,
            signal,
          }),
        );
        if (conflicts.length === 0)
          throw new JobProblem(
            "Git could not merge the base branch.",
            "NO_CONFLICT",
          );
        return conflicts;
      },

      /**
       * The agent's work as one commit to push, or null when it changed nothing.
       * What the agent left uncommitted becomes a commit with `message`.
       */
      collect: async (message: string): Promise<string | null> => {
        const read = await git.attempt({
          id: "git.collect",
          args: [
            ...[...own, "fetch", "--quiet", "--no-tags"],
            ...["--no-write-fetch-head", "--", dir, `+HEAD:${ref("work")}`],
          ],
          signal,
        });
        if (read.exitCode !== 0)
          throw new JobProblem(
            "The agent left its checkout unusable, so nothing was pushed.",
            "NO_HEAD",
          );
        const head = await resolve(ref("work"));
        if (!(await isAncestor(startSha, head)))
          throw new JobProblem(
            "The agent rewrote commits that were already there, so nothing was pushed.",
            "HISTORY_REWRITTEN",
          );

        // An index of our own, so the agent's git directory plays no part.
        const index = {
          GIT_INDEX_FILE: indexFile(clone, jobId),
        };
        const inTree = (id: string, args: string[]) =>
          git.run({
            id,
            args: [...own, "--work-tree", dir, ...args],
            cwd: dir,
            env: index,
            signal,
          });
        await inTree("git.readTree", ["read-tree", head]);
        // Repositories inside this one: submodules, and what the agent cloned
        // or made for a test. Git lists the second kind with a slash.
        const submodules = split(
          await inTree("git.lsTree", ["ls-tree", "-r", "-z", head]),
        ).flatMap((line) =>
          line.startsWith(GITLINK) ? [line.slice(line.indexOf("\t") + 1)] : [],
        );
        const nested = split(
          await inTree("git.lsFiles", [
            ...["ls-files", "--others", "--exclude-standard", "-z"],
          ]),
        ).filter((path) => path.endsWith("/"));
        if (nested.length > 0) log("warn", "git.add", "NESTED_REPOSITORY");
        await inTree("git.add", [
          ...["add", "--all", "--", "."],
          ...[...submodules, ...nested].map(
            (path) => `:(exclude,literal)${path.replace(/\/$/, "")}`,
          ),
        ]);
        const tree = (await inTree("git.writeTree", ["write-tree"])).trim();
        await rm(index.GIT_INDEX_FILE, { force: true });

        const headTree = (
          await git.run({
            id: "git.revParse",
            args: [...own, "rev-parse", "--verify", `${head}^{tree}`],
          })
        ).trim();
        const sha =
          tree === headTree
            ? head
            : (
                await git.run({
                  id: "git.commit",
                  args: [
                    ...[...own, ...from, "commit-tree", tree, "-p", head],
                    ...["-m", message],
                  ],
                })
              ).trim();
        if (sha === startSha) return null;

        // The agent has to commit the merge itself. Only it knows that a file
        // without conflict marks, such as a deleted one, is the way it should be.
        if (
          baseSha &&
          conflicts.length > 0 &&
          (!(await isAncestor(baseSha, head)) || (await hasMarks(sha)))
        )
          throw new JobProblem(
            "The agent did not finish the merge, so nothing was pushed.",
            "CONFLICT_LEFT",
          );
        return sha;
      },

      /**
       * Pushes one commit to one branch, and only when that adds to it. Git
       * refuses when somebody else pushed first. It cannot be cancelled, because
       * nobody would know whether the push arrived.
       */
      push: async (sha: string, to: Branch): Promise<void> => {
        checkNames(to);
        const result = await git.attempt({
          id: "git.push",
          args: [
            ...[...own, ...login, "push", "--porcelain", "--"],
            ...[remoteUrl(profile, to.repo), `${sha}:refs/heads/${to.name}`],
          ],
          env: loginEnv,
          timeoutMs: NETWORK_MS,
        });
        if (result.exitCode !== 0) throw remoteProblem(result, to);
      },
    };
  };

  return { open, close };
}
