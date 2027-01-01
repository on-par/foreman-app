# 0006. Harness adapter contract

Status: Accepted

## Context
The app must support any agent harness: Grok Build, Codex, Claude Code, OpenCode, Pi, GitHub Copilot CLI and others, through one generic port. All of them run headless and stream events, but with different flags, event shapes and login storage. Researched 2026-12-13:

| Harness | Headless and events | Resume | Separate login per profile |
|---|---|---|---|
| Claude Code (CLI 2.1.355, re-verified 2026-12-31) | `claude -p --output-format stream-json --verbose`, prompt on stdin (10 MB cap). Events: `system` (`init`, `permission_denied`), `assistant`, `user` (tool results), `result`. A failed sign-in or usage limit is a `result` with `subtype: "success"` and `is_error: true`. Status: `claude auth status` exits 0 when signed in, 1 when not. `--bare` skips hooks and MCP but does not use the subscription login. | `--resume <session_id>`; permission flags are passed again each time | `CLAUDE_CONFIG_DIR` (own settings, history and Keychain entry). Leave it unset for the default login. `USER` must be set, or the CLI does not find its Keychain entry. |
| Codex (0.177.4) | `codex exec --json` (JSONL: `thread.started`, `turn.*`, `item.*`); TypeScript SDK `@openai/codex-sdk`. Default sandbox read-only; `--sandbox workspace-write` to edit. | `codex exec resume <id>` or `--last` | `CODEX_HOME` (own auth.json, config and SQLite state; never share between accounts) |
| OpenCode (1.19.6) | `opencode run --format json` (JSON events); `opencode serve` exposes an HTTP API with an SSE stream at `/event`; `--attach <url>` reuses a server. By default clients share one background service per user; `--standalone` gives a private server. | `--session <id>`, `--continue`, `--fork` | `XDG_DATA_HOME` moves auth.json; `OPENCODE_CONFIG_DIR` moves config only |
| Pi (0.73.1) | `pi --mode json` (JSONL events), `pi --print`, or `pi --mode rpc` (long-lived, JSONL commands on stdin) | sessions on disk, session flags in its CLI reference (verify at adapter time) | `--agent-dir` or `PI_CODING_AGENT_DIR` |
| GitHub Copilot CLI (1.0.125) | `copilot -p "..." --output-format json` (JSONL: `assistant.message_delta`, `tool.execution_start`, `tool.execution_complete`, final `result` with session id and changed files). Permissions via `--allow-tool`, `--no-ask-user`. | session id in the result | `COPILOT_HOME` (`--config-dir` is deprecated); token via `COPILOT_GITHUB_TOKEN`, `GH_TOKEN` or `GITHUB_TOKEN` |
| Grok Build (`@xai-official/grok` 1.0.112) | `grok --output-format streaming-json` (NDJSON of ACP session updates), `streaming-messages-json`, or `json`; also speaks the Agent Client Protocol. Flag and event details come from secondary sources and must be re-verified against official docs at adapter time. | session id in the end event | `GROK_HOME` (auth, config, sessions); do not copy auth.json between homes |

Sources: https://code.claude.com/docs/en/headless, https://code.claude.com/docs/en/cli-reference, https://code.claude.com/docs/en/permissions, https://code.claude.com/docs/en/permission-modes, https://code.claude.com/docs/en/sandboxing, https://code.claude.com/docs/en/authentication, https://developers.openai.com/codex/noninteractive, https://opencode.ai/docs/cli/, https://opencode.ai/docs/server/, https://github.com/badlogic/pi-mono/blob/main/packages/coding-agent/docs/cli.md, https://github.com/badlogic/pi-mono/blob/main/packages/coding-agent/docs/rpc.md, https://docs.github.com/en/copilot/how-tos/copilot-cli/automate-copilot-cli/run-cli-programmatically, https://docs.github.com/en/copilot/reference/copilot-cli-reference/cli-command-reference, https://docs.grok.com/build/settings/reference, https://docs.aiwg.io/pages/providers--grok-build-cli-evidence.html (secondary), https://docs.runmaestro.ai/multi-provider (CODEX_HOME and XDG_DATA_HOME, secondary).

Anthropic's rules shape the Claude Code adapter. Third parties may not offer claude.ai login or subscription rate limits through the Agent SDK. Running Claude Code itself is allowed if the binary is unmodified and each end user signs in with their own credentials. Sources: https://support.claude.com/en/articles/15036540-use-the-claude-agent-sdk-with-your-claude-plan, https://code.claude.com/docs/en/legal-and-compliance.

## Decision
- Every harness is driven as the user's own installed CLI, spawned as a child process. We do not embed vendor SDKs for subscription logins, and we never modify, wrap or proxy a harness's login. The app only sets the config-dir environment variable for the active profile.
- One contract in core, per harness a pure command builder and a pure line parser:
  ```ts
  interface HarnessAdapter {
    id: HarnessId
    detect(login: HarnessLogin): Promise<{ installed: boolean; version?: string; signedIn: boolean | "unknown"; install?: { command?: string; docsUrl: string } }>
    capabilities: { resume: boolean; followUp: boolean; permissionModes: PermissionMode[]; mcp: boolean }
    command(req: RunRequest): { bin: string; args: string[]; env: Record<string,string>; cwd: string; stdin?: string; tempDir?: string }
    parse(line: string): AgentEvent[]          // pure; one stdout line in, zero or more events out
  }
  type AgentEvent =
    | { t: "session"; sessionId: string }
    | { t: "text"; delta: string } | { t: "message"; text: string }
    | { t: "tool"; id: string; name: string; phase: "start" | "end"; ok?: boolean }
    | { t: "permission"; id: string; detail: string }
    | { t: "usage"; tokens?: number; costUsd?: number }
    | { t: "done"; status: "ok" | "error" | "cancelled"; summary?: string }
    | { t: "raw"; line: string }                 // unknown lines are kept, never dropped
  ```
- **Detection** uses three things only: the binary found on the user's PATH (asked once from their login shell, because an app opened from Finder gets a minimal PATH; a fixed list of common directories is the fallback), its `--version` output, and the CLI's own status command for sign-in (each adapter names its status command after checking the official docs; "unknown" if the CLI has none). The app never reads a CLI's credential files. For a missing harness, "Install" only **shows** the install command or docs link; the app never runs an installer, package manager or script on the user's behalf.
- The process spawner is a separate port (`ProcessPort`), so run lifecycle is testable with a fake process and parsers are tested with recorded fixture lines.
- Fixtures are recorded from real CLI runs and committed; a nightly (non-gating) job re-records them to catch upstream format drift.
- Unattended permission defaults are conservative: edit inside the worktree allowed, no network or shell beyond an allow-list, set per harness from its own flags. Never use a "dangerous" or "allow all" mode by default.
- **Claude Code permissions.** What would ask a person is refused (`--permission-prompts none`, which needs CLI 2.1.259 or later).
  - `edit`: `--permission-mode acceptEdits` with the tools Bash, Edit, Glob, Grep, Read and Write. Edit and Write reach only the worktree, and not its protected paths such as `.git` and `.claude`. Every Bash command is allowed, but only inside the CLI's own sandbox: the run does not start without it and no command may leave it. The sandbox can write to the worktree, the repository's common `.git` (so `git add` and `git commit` work) and temporary directories. It can listen on localhost and reach only `registry.npmjs.org` and `registry.yarnpkg.com`. It can read most of the user's files, but not the places that usually hold logins: the CLI's own `standard` list, the Keychain, and the files of `gh`, npm, Yarn, Git, Docker and Kubernetes. So a package that needs the user's npm login does not install.
  - `readOnly`: `--permission-mode dontAsk` with Glob, Grep and Read only.
  - Denied in both: `git push`, `gh` and every MCP tool. Deny patterns miss other spellings (`git -C . push`); the sandbox's network list stops those. The app pushes.
  - `--setting-sources ""` and `--strict-mcp-config` leave out user, project and local settings, so a pull request cannot bring hooks, MCP servers or allow rules, and a user's own rules cannot widen a run. This also skips CLAUDE.md, so the run is told to read CLAUDE.md and AGENTS.md first. A model or an API key helper from the user's settings does not apply.
  - Package caches go to a directory of the run's own under `/tmp/claude/foreman`, because the sandbox refuses the usual ones, and a shared one would let one repository plant a package for the next. The app removes it after the run. Commits are unsigned, because signing asks a person or needs a hidden key.
  - Known limits: installs work with npm, yarn, bun and pnpm 10; pnpm 12 and Python installs (pip, uv) fail in the sandbox, and Go and Rust are untested.
- Scope: the first slice (M3) ships the Claude Code, Codex and OpenCode adapters. Pi, GitHub Copilot CLI and Grok Build follow, one issue and one adapter each. The Claude Code adapter spawns the user's own unmodified `claude` CLI, sets a per-profile `CLAUDE_CONFIG_DIR`, and never reads, wraps or stores its login. The port itself stays generic and names no harness.
- Each adapter is one adapter plus fixtures, no core change. If a harness needs a long-lived server (OpenCode, Pi rpc), it still fits: `command` starts it and `parse` reads its stream.
- **Re-verify against official docs when each adapter is built.** The table above is a research snapshot from 2026-12-13, partly from secondary sources. The adapter's author re-reads the vendor's current official docs, confirms every flag, event name, resume option and config-dir variable, records real fixtures, and fixes this ADR's table in the same PR.
- ACP (Agent Client Protocol) is a candidate second transport. Deferred until two harnesses need it.

## Consequences
- Adding a harness is cheap and isolated; format drift breaks one adapter and shows up in fixtures.
- We depend on each CLI's headless flags staying stable. We pin tested CLI version ranges in `detect` and warn outside them.
- The app cannot offer a login button for harnesses whose login is interactive: the profile flow shows the one command to run with the right config dir (for example `CODEX_HOME=... codex login`) and re-checks with `detect`.
- The Claude Code adapter author re-reads Anthropic's current terms and official docs when building it, as for every harness.
