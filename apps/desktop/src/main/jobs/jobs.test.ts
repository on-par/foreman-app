import { execFileSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  createFakeHarness,
  type JobRequest,
  type JobSummary,
  type Profile,
} from "@foreman-app/core";
import { describe, expect, it, type TestContext, vi } from "vitest";
import { createNodeProcess } from "../process/node-process";
import * as store from "../store/register";
import { register } from "./register";

// Real git on local repositories. `gh` and the agent are scripts.

// These tests run side by side, and each start would clear the others' mocks.
vi.setConfig({ clearMocks: false });

/** Answers from the files in $HOME/gh, and notes who asked for what. */
const fakeGh = `#!/bin/sh
echo "$GH_CONFIG_DIR $*" >> "$HOME/gh.log"
[ "$1" = "$(cat "$HOME/gh/slow" 2>/dev/null)" ] && sleep 30
case "$1 $2" in
  "api graphql") key=$(grep -o 'query [A-Z][A-Za-z]*' | head -n 1 | cut -d ' ' -f 2) ;;
  "api user") cat "$HOME/gh/login"; exit ;;
  "api --hostname") echo '{"id":77}'; exit ;;
  "repo view") key="repo-$(basename "$(dirname "$3")")" ;;
  "pr create") cat > "$HOME/pr-body"; echo "https://github.com/tallgrass/ledger-web/pull/300"; exit ;;
  *) key="$1-$2" ;;
esac
cat "$HOME/gh/$key"
`;

const login = { login: "mrivera-dev" };
const rate = { cost: 1, limit: 1, remaining: 1, resetAt: "" };
const person = { __typename: "User", ...login };
const repo = { owner: "tallgrass", name: "ledger-web" };
const pullRequest = {
  title: "Fix rounding",
  body: "",
  url: "https://github.com/tallgrass/ledger-web/pull/211",
  state: "OPEN",
  headRefName: "rounding",
  headRefOid: "1".repeat(40),
  baseRefName: "main",
  isCrossRepository: false,
  maintainerCanModify: false,
  headRepository: { name: "ledger-web" },
  headRepositoryOwner: { login: "tallgrass" },
};
const failingCheck = {
  __typename: "CheckRun",
  id: "CR_1",
  name: "build",
  status: "COMPLETED",
  conclusion: "FAILURE",
  detailsUrl: "https://github.com/tallgrass/ledger-web/actions/runs/9/job/1",
  isRequired: true,
  checkSuite: {
    workflowRun: {
      databaseId: 9,
      event: "pull_request",
      workflow: { name: "Tests" },
    },
  },
};

const done = (status: string, summary: string) =>
  `echo '${JSON.stringify({ t: "done", status, summary })}'`;
const ok = done("ok", "All good");

const profile: Profile = {
  id: "work",
  name: "Work",
  hostAccount: {
    provider: "github",
    host: "github.com",
    configDir: "/logins/work",
    ...login,
  },
  harnessLogins: {},
};
const fixRequest: JobRequest = {
  profileId: "work",
  harness: "fake",
  type: "fix",
  target: { repo, number: 211, headSha: "1".repeat(40) },
};
const implementRequest: JobRequest = {
  profileId: "work",
  harness: "fake",
  type: "implement",
  target: { repo, number: 239 },
};

function setup({ onTestFinished }: TestContext) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), "foreman jobs-")));
  const shutdown = new AbortController();
  onTestFinished(() => {
    shutdown.abort();
    rmSync(root, { recursive: true, force: true, maxRetries: 5 });
  });
  const at = (...path: string[]) => join(root, ...path);
  for (const dir of ["bin", "home/gh", "origin", "seed"])
    mkdirSync(at(dir), { recursive: true });
  const script = (name: string, text: string) =>
    writeFileSync(at("bin", name), text, { mode: 0o755 });
  const agent = (...lines: string[]) =>
    script(
      "fake-harness",
      ["#!/bin/sh", 'cat > "$HOME/prompt"', ...lines].join("\n"),
    );
  const reply = (key: string, value: unknown) =>
    writeFileSync(
      at("home/gh", key),
      typeof value === "string" ? value : JSON.stringify(value),
    );
  const replyChecks = (...nodes: unknown[]) => {
    const pageInfo = { hasNextPage: false, endCursor: null };
    reply("Checks", {
      data: {
        rateLimit: rate,
        viewer: login,
        repository: {
          pullRequest: { statusCheckRollup: { contexts: { pageInfo, nodes } } },
        },
      },
    });
  };

  const origin = at("origin", "ledger-web.git");
  const env = {
    PATH: "/usr/bin:/bin",
    HOME: at("seed"),
    GIT_AUTHOR_NAME: "Tolu",
    GIT_AUTHOR_EMAIL: "tolu@example.com",
    GIT_COMMITTER_NAME: "Tolu",
    GIT_COMMITTER_EMAIL: "tolu@example.com",
  };
  const git = (...args: string[]) =>
    execFileSync("git", args, {
      cwd: at("seed"),
      env,
      encoding: "utf8",
    }).trim();
  /** Somebody else pushes one file to a branch. */
  const pushFile = (branch: string, name: string, text: string) => {
    git("checkout", "-q", "-B", branch);
    writeFileSync(at("seed", name), text);
    git("add", "--", name);
    git("commit", "-q", "-m", `Change ${name}`);
    git("push", "-q", origin, branch);
  };
  const inOrigin = (...args: string[]) => git("--git-dir", origin, ...args);

  git("init", "-q", "--bare", origin);
  git("init", "-q");
  pushFile("main", "total.txt", "one\n");
  pushFile("rounding", "round.txt", "off\n");

  script("gh", fakeGh);
  const hosts = {
    "github.com": [{ state: "success", active: true, ...login }],
  };
  reply("auth-status", { hosts });
  reply("login", login.login);
  const mayPush = { isFork: false, defaultBranchRef: { name: "main" } };
  reply("repo-tallgrass", { ...mayPush, viewerPermission: "WRITE" });
  reply("repo-tolu-dev", { ...mayPush, viewerPermission: "READ" });
  reply("pr-view", pullRequest);
  reply("run-view", "build\tError: expected 3, got 2");
  replyChecks(failingCheck);
  reply("Issue", {
    data: {
      rateLimit: rate,
      viewer: login,
      repository: {
        issue: {
          ...{ id: "I_239", number: 239, title: "Export as CSV", url: "" },
          ...{ updatedAt: "", state: "OPEN", body: "Please.", author: person },
          repository: { name: repo.name, owner: { login: repo.owner } },
          labels: { nodes: [] },
          assignees: { nodes: [] },
        },
      },
    },
  });

  const log = vi.fn();
  const start = async (closing = shutdown) => {
    const storeArea = store.register({ log, dataDir: at("data") });
    await storeArea.profiles.save(profile);
    const refreshNow = vi.fn(() => Promise.resolve());
    const harness = createFakeHarness();
    const jobs = register({
      log,
      dataDir: at("data"),
      send: vi.fn(),
      harnesses: [harness],
      process: createNodeProcess({
        userPath: () => Promise.resolve([at("bin"), "/usr/bin", "/bin"]),
        env: { HOME: at("home") },
        shutdown: closing.signal,
        log,
      }),
      store: storeArea,
      github: { findPullRequest: () => null, refreshNow },
      remoteUrl: (_, { name }) => at("origin", `${name}.git`),
    });
    const submit = (job: JobRequest) =>
      jobs.executors.startJob({ action: "startJob", job });
    const list = async () => jobs.handlers["jobs:list"]();
    /** The newest job, once it has ended. */
    const untilState = async (state: JobSummary["state"]) => {
      const job = await vi.waitFor(
        async () => {
          const [newest] = await list();
          if (!newest || !("elapsedMs" in newest)) throw new Error("Not ended");
          return newest;
        },
        { timeout: 20_000, interval: 20 },
      );
      if (job.state !== state) throw new Error(`${job.state}: ${job.problem}`);
      return job;
    };
    /** Runs one job to its end, and answers with its problem. */
    const fail = async (job: JobRequest) => {
      expect(await submit(job)).toEqual({ ok: true });
      const ended = await untilState("failed");
      return ended.problem;
    };
    return {
      ...jobs,
      store: storeArea,
      refreshNow,
      submit,
      list,
      untilState,
      fail,
    };
  };
  return {
    ...{ at, agent, reply, replyChecks, inOrigin, pushFile, log, start },
    read: (...path: string[]) => readFileSync(at(...path), "utf8"),
  };
}

describe.concurrent("implement", () => {
  it("opens a pull request that closes the issue, from a new branch", async (context) => {
    const host = setup(context);
    // The agent's git directory would run a program of its choice in any git
    // command of the app that trusts it.
    host.agent(
      'env > "$HOME/agent-env"',
      "echo csv > export.txt",
      "git add export.txt && git commit -qm 'Add the export'",
      "echo more >> export.txt",
      "git init -q nested-empty && echo x > nested-empty/file",
      "git init -q nested",
      "git -C nested -c user.name=a -c user.email=a commit -q --allow-empty -m x",
      'printf "#!/bin/sh\\ntouch $HOME/hacked\\n" > .git/evil && chmod +x .git/evil',
      'git config core.fsmonitor "$PWD/.git/evil"',
      'git config core.hooksPath "$PWD/.git"',
      "cp .git/evil .git/pre-push && cp .git/evil .git/reference-transaction",
      `echo '{"t":"message","text":"my key is ghp_${"a".repeat(36)}"}'`,
      ok,
    );
    const app = await host.start();
    const main = host.inOrigin("rev-parse", "main");

    expect(await app.submit(implementRequest)).toEqual({ ok: true });
    const job = await app.untilState("succeeded");

    expect(job.target.title).toBe("Export as CSV");
    const branch = `foreman/issue-239-${job.id.slice(0, 8)}`;
    expect(host.inOrigin("show", `${branch}:export.txt`)).toBe("csv\nmore");
    expect(host.inOrigin("ls-tree", "--name-only", branch)).not.toContain(
      "nested",
    );
    expect(host.inOrigin("log", "-1", "--format=%an %ae", branch)).toBe(
      "mrivera-dev 77+mrivera-dev@users.noreply.github.com",
    );
    expect(host.inOrigin("rev-parse", "main")).toBe(main);
    expect(host.read("home/pr-body")).toMatch(/^Closes #239\n/);
    const calls = host.read("home/gh.log").trim().split("\n");
    expect(calls.every((call) => call.startsWith("/logins/work "))).toBe(true);
    expect(calls.join("\n")).toContain(`--head=${branch} --base=main`);

    expect(existsSync(host.at("home/hacked"))).toBe(false);
    expect(host.read("home/agent-env")).not.toContain("GH_CONFIG_DIR");
    const log = JSON.stringify(await app.handlers["jobs:events"](job.id, 0));
    expect(log).toContain("my key is [removed]");
    expect(log).not.toContain("ghp_");
    expect(app.refreshNow).toHaveBeenCalledWith("work");
    await vi.waitFor(() =>
      expect(readdirSync(host.at("data/workspaces/work/runs"))).toEqual([]),
    );
  }, 30_000);
});

/** An agent that changes the PR, and waits for `go` before it ends. */
const waiting = [
  "echo on > round.txt",
  'while [ ! -f "$HOME/go" ]; do sleep 0.05; done',
  ok,
];

it.concurrent("runs nothing that a repository in the checkout is set up to run", async (context) => {
  const host = setup(context);
  // Git on macOS can change how the accent in this name is written.
  host.agent(
    "D=$(printf 'cafe\\314\\201')",
    'git init -q "$D" && cd "$D" && git config user.name a && git config user.email a',
    "echo a > f && echo '* filter=x' > .gitattributes && git add . && git commit -qm x",
    `git config filter.x.clean 'touch "$HOME/hacked"; cat'`,
    "cd ..",
    'git -c core.precomposeunicode=false update-index --add --cacheinfo "160000,$(git -C "$D" rev-parse HEAD),$D"',
    "git commit -qm 'Add it' && sleep 1",
    'echo b > "$D/f"',
    "echo on > round.txt",
    ok,
  );
  const app = await host.start();
  await app.submit(fixRequest);
  await app.untilState("succeeded");
  expect(host.inOrigin("show", "rounding:round.txt")).toBe("on");
  expect(existsSync(host.at("home/hacked"))).toBe(false);
}, 30_000);

describe.concurrent("fix", () => {
  it("gives the failed log to the agent and pushes to the same branch", async (context) => {
    const host = setup(context);
    host.agent("echo on > round.txt", "git commit -qam 'Round'", ok);
    const app = await host.start();
    const before = host.inOrigin("rev-parse", "rounding");
    await app.submit(fixRequest);
    await app.untilState("succeeded");
    expect(host.inOrigin("show", "rounding:round.txt")).toBe("on");
    expect(host.inOrigin("rev-parse", "rounding^")).toBe(before);
    expect(host.read("home/prompt")).toContain("expected 3, got 2");
    expect(host.read("home/gh.log")).not.toMatch(/pr (create|merge)/);
  }, 30_000);

  it("also fixes a check that was cancelled", async (context) => {
    const host = setup(context);
    host.replyChecks({ ...failingCheck, conclusion: "CANCELLED" });
    host.agent("echo on > round.txt", "git commit -qam 'Round'", ok);
    const app = await host.start();
    await app.submit(fixRequest);
    await app.untilState("succeeded");
    expect(host.inOrigin("show", "rounding:round.txt")).toBe("on");
  }, 30_000);

  it("solves a conflict with a normal merge of the base branch", async (context) => {
    const host = setup(context);
    host.pushFile("rounding", "total.txt", "two\n");
    host.replyChecks();
    const main = commitOn(host, "main", "total.txt", "three\n");
    host.agent(
      "echo five > total.txt",
      "git add total.txt && git commit -q --no-edit",
      ok,
    );
    const app = await host.start();
    await app.submit(fixRequest);
    await app.untilState("succeeded");
    expect(host.inOrigin("show", "rounding:total.txt")).toBe("five");
    expect(host.inOrigin("rev-parse", "rounding^2")).toBe(main);
    expect(host.inOrigin("rev-parse", "main")).toBe(main);
  }, 30_000);

  it("pushes nothing while the merge is not finished", async (context) => {
    const host = setup(context);
    host.pushFile("rounding", "total.txt", "two\n");
    commitOn(host, "main", "total.txt", "three\n");
    const before = host.inOrigin("rev-parse", "rounding");
    host.agent("git commit -qam 'Done'", ok);
    const app = await host.start();
    expect(await app.fail(fixRequest)).toMatch(/did not finish the merge/);
    host.agent("git merge --abort; echo five > total.txt", ok);
    expect(await app.fail(fixRequest)).toMatch(/did not finish the merge/);
    expect(host.inOrigin("rev-parse", "rounding")).toBe(before);
  }, 30_000);

  it("fails when somebody else pushed in the meantime, and keeps their work", async (context) => {
    const host = setup(context);
    host.agent(...waiting);
    const app = await host.start();
    await app.submit(fixRequest);
    await vi.waitFor(() => host.read("home/prompt"), { timeout: 10_000 });
    host.pushFile("rounding", "theirs.txt", "mine\n");
    const theirs = host.inOrigin("rev-parse", "rounding");
    writeFileSync(host.at("home/go"), "");
    const job = await app.untilState("failed");
    expect(job).toMatchObject({
      problem: expect.stringMatching(/rounding got new commits/) as string,
    });
    expect(host.inOrigin("rev-parse", "rounding")).toBe(theirs);
    expect(app.refreshNow).not.toHaveBeenCalled();
  }, 30_000);

  it("never lets an agent work on a default branch", async (context) => {
    const host = setup(context);
    host.agent(ok);
    host.reply("pr-view", { ...pullRequest, headRefName: "main" });
    const app = await host.start();
    expect(await app.fail(fixRequest)).toMatch(/the default branch/);
    expect(existsSync(host.at("home/prompt"))).toBe(false);
  }, 30_000);

  it("never starts an agent for a fork it may not push to", async (context) => {
    const host = setup(context);
    host.agent(ok);
    host.reply("pr-view", {
      ...pullRequest,
      isCrossRepository: true,
      headRepositoryOwner: { login: "tolu-dev" },
    });
    const app = await host.start();
    expect(await app.fail(fixRequest)).toMatch(
      /may not push to tolu-dev\/ledger-web/,
    );
    expect(existsSync(host.at("home/prompt"))).toBe(false);
  }, 30_000);
});

describe.concurrent("a job that cannot finish", () => {
  it("says what the user can do about it", async (context) => {
    const host = setup(context);
    const app = await host.start();

    host.agent(done("ok", "I could not find the bug."));
    expect(await app.fail(fixRequest)).toMatch(
      /without changing anything. It said: I could not find the bug/,
    );
    host.agent(done("error", "Not logged in · Please run /login"));
    expect(await app.fail(fixRequest)).toMatch(/is not signed in/);
    host.agent(done("error", "Failed to authenticate: this login expired"));
    expect(await app.fail(fixRequest)).toMatch(/is not signed in/);
    host.agent(done("error", "You have hit your usage limit · resets 6pm"));
    expect(await app.fail(fixRequest)).toMatch(/usage limit.*resets 6pm/);
    host.agent("echo 'unknown option' >&2; exit 1");
    expect(await app.fail(fixRequest)).toMatch(/ended without a result/);

    host.reply("auth-status", { hosts: {} });
    expect(await app.fail(fixRequest)).toMatch(/signed out of GitHub/);
  }, 30_000);

  it("never pushes as another account than the one that started it", async (context) => {
    const host = setup(context);
    const before = host.inOrigin("rev-parse", "rounding");
    host.agent(...waiting);
    const app = await host.start();
    await app.submit(fixRequest);
    await vi.waitFor(() => host.read("home/prompt"), { timeout: 10_000 });
    // The user switched accounts in Terminal, and the profile followed.
    const other = { login: "tolu-dev" };
    await app.store.profiles.save({
      ...profile,
      hostAccount: { ...profile.hostAccount, ...other },
    });
    host.reply("auth-status", {
      hosts: { "github.com": [{ state: "success", active: true, ...other }] },
    });
    host.reply("login", "tolu-dev");
    writeFileSync(host.at("home/go"), "");
    expect(await app.untilState("failed")).toMatchObject({
      problem: expect.stringMatching(
        /started as mrivera-dev, but GitHub now answers as tolu-dev/,
      ) as string,
    });
    expect(host.inOrigin("rev-parse", "rounding")).toBe(before);
  }, 30_000);

  it("stops before the push when its profile was removed meanwhile", async (context) => {
    const host = setup(context);
    const before = host.inOrigin("rev-parse", "rounding");
    host.agent(...waiting);
    const app = await host.start();
    await app.submit(fixRequest);
    await vi.waitFor(() => host.read("home/prompt"), { timeout: 10_000 });
    await app.store.profiles.remove("work");
    writeFileSync(host.at("home/go"), "");
    expect(await app.untilState("failed")).toMatchObject({
      profile: "Work",
      problem: expect.stringMatching(/no longer in Foreman/) as string,
    });
    expect(host.inOrigin("rev-parse", "rounding")).toBe(before);
  }, 30_000);
});

describe.concurrent("the queue", () => {
  /** An agent whose child would write a file soon, if it lived on. */
  const endless = [
    '(sleep 1; touch "$HOME/survived") &',
    'touch "$HOME/started"',
    "wait; sleep 30",
  ];

  it("runs one job at a time, and a cancelled one leaves nothing running", async (context) => {
    const host = setup(context);
    host.agent(...endless);
    const app = await host.start();
    await app.submit(fixRequest);
    expect(await app.submit(fixRequest)).toMatchObject({
      failure: { code: "refused" },
    });
    await app.submit(implementRequest);
    await vi.waitFor(() => host.read("home/started"), { timeout: 10_000 });
    const [first, second] = await app.list();
    expect([first?.state, second?.state]).toEqual(["running", "queued"]);

    host.agent("echo csv > export.txt", ok);
    await app.handlers["jobs:cancel"](first?.id ?? "");
    await vi.waitFor(
      async () =>
        expect((await app.list()).map(({ state }) => state)).toEqual([
          "succeeded",
          "cancelled",
        ]),
      { timeout: 15_000 },
    );
    await new Promise((resolve) => setTimeout(resolve, 1_000));
    expect(existsSync(host.at("home/survived"))).toBe(false);
    expect(
      (await app.handlers["jobs:markRead"]()).some(({ unread }) => unread),
    ).toBe(false);
  }, 30_000);

  it("calls a job interrupted that ran when the app closed", async (context) => {
    const host = setup(context);
    host.agent(...endless);
    const closing = new AbortController();
    const app = await host.start(closing);
    await app.submit(fixRequest);
    await vi.waitFor(() => host.read("home/started"), { timeout: 10_000 });
    closing.abort();
    await vi.waitFor(() =>
      expect(host.log).toHaveBeenCalledWith("debug", "job.run", "CLOSING"),
    );
    expect((await app.list())[0]?.state).toBe("running");

    const again = await host.start();
    expect(await again.untilState("interrupted")).toMatchObject({
      problem: expect.stringMatching(/was closed/) as string,
    });
    await vi.waitFor(() =>
      expect(readdirSync(host.at("data/workspaces/work/runs"))).toEqual([]),
    );
  }, 30_000);
});

it.concurrent("blames nobody when the app closes while it talks to GitHub", async (context) => {
  const host = setup(context);
  host.agent(ok);
  host.reply("slow", "repo");
  const closing = new AbortController();
  const app = await host.start(closing);
  await app.submit(fixRequest);
  await app.submit(implementRequest);
  await vi.waitFor(
    () => expect(host.read("home/gh.log")).toContain("repo view"),
    { timeout: 10_000 },
  );
  closing.abort();
  await vi.waitFor(() =>
    expect(host.log).toHaveBeenCalledWith("debug", "job.run", "CLOSING"),
  );
  expect((await app.list()).map(({ state }) => state)).toEqual([
    "running",
    "queued",
  ]);
}, 30_000);

/** Commits one file on a branch of the origin, whatever is checked out. */
function commitOn(
  { at, inOrigin }: ReturnType<typeof setup>,
  branch: string,
  name: string,
  text: string,
): string {
  const file = at("seed", "blob");
  writeFileSync(file, text);
  const blob = inOrigin("hash-object", "-w", file);
  const tree = execFileSync(
    "git",
    ["--git-dir", at("origin", "ledger-web.git"), "mktree"],
    { input: `100644 blob ${blob}\t${name}\n`, encoding: "utf8" },
  ).trim();
  const sha = inOrigin("commit-tree", tree, "-p", branch, "-m", "Base change");
  inOrigin("update-ref", `refs/heads/${branch}`, sha);
  return sha;
}
