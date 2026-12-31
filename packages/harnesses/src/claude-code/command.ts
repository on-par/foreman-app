import type {
  HarnessCommand,
  HarnessLogin,
  PermissionMode,
  RunRequest,
} from "@foreman-app/core";

/**
 * The variables that select a login. The CLI looks up its Keychain entry under
 * USER, so without it a signed-in Mac seems signed out. A config directory has
 * an entry of its own, even when it is the default one, so null sets nothing.
 */
export const loginEnv = (
  user: string,
  login: HarnessLogin | null,
): Record<string, string> => ({
  USER: user,
  ...(login ? { CLAUDE_CONFIG_DIR: login.configDir } : {}),
});

/** Where installs get packages from. Nothing else on the network answers. */
const packageRegistries = ["registry.npmjs.org", "registry.yarnpkg.com"];

/** The CLI's own sandbox: it holds every Bash command and all that one starts. */
const sandbox = {
  enabled: true,
  failIfUnavailable: true,
  allowUnsandboxedCommands: false,
  network: {
    allowedDomains: packageRegistries,
    strictAllowlist: true,
    // Tests start servers on localhost.
    allowLocalBinding: true,
  },
};

/** A directory that sandboxed commands may write to. */
const cache = "/tmp/claude/foreman";

const editEnv = {
  // One run answers once. Work left in the background would answer again.
  CLAUDE_CODE_DISABLE_BACKGROUND_TASKS: "1",
  // The usual caches are outside the worktree, so the sandbox refuses them.
  npm_config_cache: `${cache}/npm`,
  PNPM_HOME: `${cache}/pnpm`,
  YARN_CACHE_FOLDER: `${cache}/yarn`,
  XDG_CACHE_HOME: `${cache}/cache`,
  // Node's own fetch, and so Corepack, otherwise misses the sandbox's proxy.
  NODE_USE_ENV_PROXY: "1",
  // Signing asks a person, or needs a key that the sandbox hides.
  GIT_CONFIG_COUNT: "1",
  GIT_CONFIG_KEY_0: "commit.gpgsign",
  GIT_CONFIG_VALUE_0: "false",
};

/** What a run may do (ADR 0006). Whatever would ask a person is refused. */
const permissions: Record<
  PermissionMode,
  { args: readonly string[]; env: Readonly<Record<string, string>> }
> = {
  readOnly: {
    args: ["--permission-mode", "dontAsk", "--tools", "Read,Glob,Grep"],
    env: {},
  },
  edit: {
    args: [
      "--permission-mode",
      "acceptEdits",
      "--tools",
      "Bash,Edit,Glob,Grep,Read,Write",
      // Safe only because no command can leave the sandbox.
      "--allowedTools",
      "Bash",
      "--settings",
      JSON.stringify({ sandbox }),
    ],
    env: editEnv,
  },
};

/** The CLI skips these files together with the project's settings. */
const readInstructions =
  "Before anything else, read CLAUDE.md and AGENTS.md in the working directory, if they exist, and follow the project rules in them.";

/** Starts the user's own `claude`. The prompt is its input, never an argument. */
export function claudeCommand(
  user: string,
  { prompt, cwd, login, permissionMode, resumeSessionId }: RunRequest,
): HarnessCommand {
  const { args, env } = permissions[permissionMode];
  return {
    bin: "claude",
    args: [
      "-p",
      "--output-format",
      "stream-json",
      "--verbose",
      ...(resumeSessionId ? ["--resume", resumeSessionId] : []),
      // A pull request may bring its own hooks, MCP servers and allow rules.
      "--setting-sources",
      "",
      "--strict-mcp-config",
      "--permission-prompts",
      "none",
      "--append-system-prompt",
      readInstructions,
      ...args,
      // The app pushes. The sandbox stops what these patterns miss.
      "--disallowedTools",
      "Bash(git push *)",
      "Bash(gh *)",
      "mcp__*",
    ],
    env: { ...loginEnv(user, login), ...env },
    cwd,
    stdin: prompt,
  };
}
