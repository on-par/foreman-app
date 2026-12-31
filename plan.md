# Foreman desktop app: plan

Status: working plan. Decisions are recorded in `docs/adr/`; work is tracked in GitHub Issues, by milestone.

## Vision

Foreman is a free, open-source desktop app for triaging pull requests and sending coding agents at repos, issues and PRs from your own machine, with any agent harness and any number of accounts.
Foreman Cloud, the hosted service, is an optional backend that adds cloud runs, containers and automation. The app works fully without it.

## Architecture sketch

```
apps/desktop        Electron main (composition root, local adapters, IPC) + renderer (React)
packages/core       pure TypeScript: PR classification, triage grouping, job and queue model,
                    profile model, and the port interfaces. No I/O, no React, no Electron.
packages/ui         Primer-based presentational React. Props in, callbacks out. No fetching.
packages/providers  git host / tracker / CI adapters (GitHub first). Normalise to core types.
packages/harnesses  harness adapters (Claude Code, Codex and OpenCode first): command builder + event parser per CLI.
```

Ports (defined in core, implemented by hosts): ProviderAdapter, HarnessAdapter, JobRunner, UiStateStore, ProfileStore, CloudClient.
- Desktop supplies local adapters: `gh` CLI per profile, local harness CLIs, a local process JobRunner, SQLite.
- Foreman web (separate private repo, later) supplies server adapters and consumes `core` and `ui` straight from git.
- Cloud-only features live in the private repo behind `capabilities.cloudRuns` (`on` / `locked` / `absent`).
- Actions (UI buttons, agent chat, MCP tools) all go through one action service, so a click and an agent do the same thing. Merge is one of them: squash only, guarded by `--match-head-commit`, always confirmed.

Key choices: Electron 45 + electron-vite 6; npm workspaces, no Turborepo; TypeScript 6.0.3; Primer React + a thin brand layer; `gh` CLI for GitHub in v1, GitHub App later; each login is an isolated config dir per profile; harnesses are the user's own CLIs spawned as child processes (Claude Code, Codex and OpenCode first); SQLite via `node:sqlite`; Vitest + Stryker gate; no secrets in the app; macOS first, Linux and Windows built unsigned in CI; MIT licence.

## Milestones

| | Outcome | Done when |
|---|---|---|
| M0 Scaffold | Empty hardened Electron window, monorepo, `npm run verify`, CI runs it, Primer theme | A fresh clone passes `npm run verify` and the Playwright smoke test |
| M1 PR triage, read-only | GitHub PRs grouped Broken / Needs attention / Nothing, stat cards, tabs, search, favorites, account switcher | You see your real PRs, grouped correctly, and can switch GitHub accounts |
| M2 PR actions | Update branch (branch behind), Ready for review, Approve, Review, squash Merge, plus checks and Actions run view | Each row's primary action works and fails visibly |
| M3 Run a harness | Claude Code, Codex and OpenCode run locally on a PR or issue in a worktree and open a PR; issues view; jobs bell | "Implement with <harness>" on an issue ends in a PR that closes it |
| M4 Queue and chat | Persistent reorderable queue, lanes, resume after sleep or restart, follow-ups, read-only agent chat, local MCP actions | Queue 3 jobs, quit the app mid-run, reopen: it resumes |
| Later | Pi, Copilot CLI, Grok Build; Azure DevOps; Linear, Jira, ADO boards; Foreman Cloud runner; packaging; auto-queue | |

## Design calls

1. GraphQL and rate limits: one aliased GraphQL request per refresh through `gh api graphql`; poll 60 s focused, 5 min blurred, back off on `rateLimit.remaining` and Retry-After. (ADR 0007, 0008)
2. Desktop auth and token storage: v1 has none; `gh` owns the token in its own per-profile config dir, signed in with gh's device flow (scopes repo, read:org, workflow). A GitHub App with device flow and `safeStorage` comes later. (ADR 0008, 0013)
3. Entitlement: `capabilities.cloudRuns` is a host prop from a Foreman Cloud handshake after "Connect Foreman" (browser plus deep link). Cached for the session, rechecked hourly. Fails to `locked`; `absent` when no cloud adapter is wired. (ADR 0015)
4. Run feed: local runs are rows in SQLite linked to a PR or issue by explicit reference, never guessed from branch names. Cloud runs arrive as polled `RunInfo` with the same reference. Issue runs with no PR yet show only in the jobs panel. (ADR 0010, 0015)
5. Local runs: keep `RunInfo.where = "local" | "cloud"`. Local is the main case. (ADR 0010)
6. Favorites, mutes, collapsed groups: behind a `UiStateStore` port; desktop stores them in SQLite per profile; web may sync them. (ADR 0011)
7. CODEOWNERS: skipped for v1. "Review requested" means you or a team you belong to is requested, using GitHub's `review-requested:@me` search. (ADR 0007)
8. Package setup and CSS: `packages/ui` in the monorepo, React 19.3, plain CSS custom properties from Primer primitives plus one brand file; no Tailwind, no CSS-in-JS, no bundled fonts, no Storybook in v1 (fixture-driven states in a dev route). (ADR 0004)
9. Minimum browser: desktop is whatever Electron 45 ships (Chromium 156). Foreman web: current and previous major of Chrome, Edge, Firefox and Safari; container queries and `:has()` are fine. (ADR 0004)
10. Branding: the Foreman accent and brand layer ship in the public package (they hold no secrets); fonts and the sawtooth ornament do not. (ADR 0004, 0015)
11. Custom tokens vs Primer: Primer is the base for every semantic color, radius, spacing and type; the design's tokens map onto Primer functional variables, and only the accent and layout sizes stay as `--fm-*` tokens. Mapping table in ADR 0004.

Also settled: classification runs client side in `packages/core` on normalised data, so desktop and web group identically (ADR 0005).

## Decisions

- MIT licence.
- The first slice ships the Claude Code, Codex and OpenCode adapters. The Claude Code adapter spawns the user's own unmodified `claude` CLI with a per-profile config dir and never touches its login. One adapter issue per harness (Codex, OpenCode, Claude Code, Pi, Copilot CLI, Grok Build); the port stays generic; each adapter re-verifies its CLI's flags against official docs when built.
- macOS first; Linux and Windows build in CI but stay unsigned.
- The app can merge PRs: squash only, with a match-head-commit guard, through the profile's `gh`, confirmed every time.
- Grouping defaults accepted: drafts are never Broken; a blocked run counts as Broken; changes requested is Needs attention; bot PRs follow the same rules; stale is a fixed 30 days.
- Foreman web consumes `core` and `ui` straight from git (a pinned submodule), not npm.
- Jobs are pinned to the profile they started with.
- Harness detection uses PATH, `--version` and the CLI's own status command; Install only shows the command or docs and never runs an installer.
- "Let chat take actions" is enforced in the main process through the shared action catalog. Merge, close, posting comments or reviews, starting cloud runs and deletes always confirm.
- Required checks come from `statusCheckRollup` `isRequired`; behind-main from `mergeStateStatus` BEHIND.
- Dark mode uses Primer themes and follows the system setting.
- UI state is local per profile behind a `UiStateStore` port.
- Local app runs have no separate check phase: a local run ends when the harness finishes and the PR is open, and the user reviews the PR. Cloud runs keep whatever Foreman Cloud does.
- npm workspaces and TypeScript 6.0.3 (TypeScript 7 breaks Stryker's TypeScript checker and typescript-eslint).

## Open questions

None blocking M0.
