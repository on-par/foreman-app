# 0003. Monorepo with npm workspaces

Status: Accepted

## Context
One monorepo per product. The repo holds the desktop app and shared packages that Foreman web will reuse. The maintainer chose npm over pnpm. Node 26.15 LTS bundles npm 11.21.3; npm 12.2.3 is the newest release (https://www.npmjs.com/package/npm).

## Decision
- npm workspaces: `apps/desktop`, `packages/core`, `packages/ui`, `packages/providers`, `packages/harnesses`. One lockfile (`package-lock.json`), committed.
- Use the npm that ships with the pinned Node (11.21.3 with Node 26.15). Moving to npm 12 is a routine upgrade once Node bundles it; do not add a global install step for it now. Pin Node in `.node-version` and `engines`.
- Workspace packages are named `@foreman-app/*`, are marked `private`, and are never published to npm. Foreman web consumes `core` and `ui` straight from git (ADR 0015).
- Run scripts with `npm run <script> --workspaces --if-present` or `-w <path>`. No Turborepo or Nx until `npm run verify` is measurably slow. TypeScript project references give incremental builds.
- Workspace dependencies use `"*"` ranges (npm links them locally). npm hoists, so undeclared imports can resolve by accident: lint with `import/no-extraneous-dependencies` (or an equivalent rule) so every package declares what it imports.
- One root TypeScript config, one lint config, one Vitest workspace config.
- Dependency direction is enforced by lint: `core` imports nothing from other packages; `ui` imports only `core` types; `providers` and `harnesses` import `core`; `apps/*` import everything.
- Shared packages export TypeScript source (`exports` points at `src`) so a consumer's bundler compiles them. No build step is needed to consume them from git.

## Consequences
- One install, one lockfile, atomic cross-package changes, no extra tool to install.
- npm workspaces have fewer features than pnpm (no strict isolation, no workspace protocol); the lint rule above is the guard.
- npm cannot install a subdirectory of a git repo as a dependency, which shapes how Foreman web consumes these packages (ADR 0015).
