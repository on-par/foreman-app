# AGENTS.md

Rules for every contributor, human or agent. Decisions live in [docs/adr](docs/adr); the roadmap is [plan.md](plan.md); work is in GitHub Issues.

## Architecture

- npm workspaces: `apps/desktop`, `packages/core`, `packages/ui`, `packages/providers`, `packages/harnesses`.
- `core` is pure TypeScript with no I/O, React or Electron and holds the domain logic and port interfaces. `ui` is Primer-based presentational React. Adapters implement ports; the desktop app composes them. Dependency direction is enforced by lint (ADR 0003, 0005).
- Shared packages export TypeScript source so Foreman web can consume them straight from git (ADR 0015).
- One action service performs every user action; buttons, chat and MCP tools all call it (ADR 0005, 0016).

## Rules

1. `npm run verify` is the source of truth. CI runs only that. Run it before every push.
2. Latest stable versions, except TypeScript, which stays on 6.0.3 (ADR 0002).
3. YAGNI and DRY. No speculative abstractions.
4. Behaviour tests only: business, workflow and functional logic. No tests for styling, types, plain values, constants or snapshots alone. Prefer stronger types over tests.
5. Coverage floor 80% lines; Stryker mutation testing is the real gate. Lint bans tests without assertions, snapshot-only tests, mocking the unit under test, and constant assertions.
6. Docs are this file, the ADRs and a short README. No other documentation folders. Change an architecture decision with a new ADR.
7. Never read, create, print, commit or store a secret value. Tokens belong to each CLI's own login or to the OS keychain through Electron `safeStorage`. If a task seems to need a secret, stop and ask.
8. Merge is a user-confirmed action: squash only, with `--match-head-commit`, never `--admin` or `--auto`. A job or agent never merges on its own.
9. Never add vendor, pricing or infrastructure details of any hosted service to this repo. Cloud-only code lives in the private repo behind `capabilities.cloudRuns`. The one exception is the thin client for the service's public MCP endpoint (ADR 0017).
10. Harness adapters: re-verify the CLI's flags against its official docs when you build or change the adapter, record real fixtures, and update ADR 0006.

## Consuming `core` and `ui` from another repo

1. Add this repo as a git submodule pinned to a tag or commit.
2. List `<submodule>/packages/core` and `<submodule>/packages/ui` in the consumer's own npm `workspaces`.
3. Import `@foreman-app/core` and `@foreman-app/ui`. Both export TypeScript source, so the consumer's bundler must compile them; there is no build step.
4. To upgrade, bump the submodule and review the diff (ADR 0015).

## ADR index

0001 record decisions, 0002 Electron and build tool, 0003 monorepo and npm, 0004 UI stack and theming, 0005 layering, 0006 harness adapter contract, 0007 provider adapter contract, 0008 GitHub access, 0009 multi-account profiles, 0010 background jobs, 0011 local persistence, 0012 tests and quality gates, 0013 secrets, 0014 feature flags, 0015 relationship to Foreman Cloud, 0016 MCP as the action layer, 0017 thin Foreman Cloud client, 0018 macOS packaging.
