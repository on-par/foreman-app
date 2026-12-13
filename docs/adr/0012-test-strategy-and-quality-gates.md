# 0012. Test strategy and quality gates

Status: Proposed

## Context
The maintainer's rules: unit tests cover business, workflow and functional logic only, not styling, types or plain values; prefer strong types to tests; an 80% line coverage floor with mutation testing as the real quality gate; ban shallow tests with lint; a local verify script is the source of truth and CI only runs it. Versions found (all checked against TypeScript 6.0.3, ADR 0002): TypeScript 6.0.3, Vitest 5.1.2 (Node ^22.12, ^24 or >=26), @vitest/coverage-v8 5.1.2, Stryker 10.1.1 (core and vitest-runner), Playwright 1.66.0 (`_electron` for Electron), ESLint 10.17.0, typescript-eslint 8.75.0 (TypeScript >=4.8.4 <6.1.0), @stryker-mutator/typescript-checker 10.1.1, @vitest/eslint-plugin 1.6.28, Testing Library React 16.3.3, jsdom 31.3.0, Biome 2.6.11.

## Decision
- `npm run verify` runs, in order, and fails fast: typecheck, lint, format check, unit tests with coverage, mutation tests, build, Electron smoke test. CI runs exactly `npm run verify` on macOS and Linux, plus a Windows build. Nothing else is gating.
- Unit tests (Vitest): only `core`, parsers and normalisers in `harnesses` and `providers`, and the main-process state machines. Test through public functions with real inputs. Recorded CLI and GraphQL fixtures feed adapters.
- No unit tests for styling, props passthrough, types, constants or snapshot-only checks. UI gets a few behaviour tests (keyboard, grouping on screen, one primary action per row) with Testing Library, and the Playwright Electron test covers boot, one happy-path triage on fixtures, and no console errors.
- Coverage: 80% lines floor, enforced in Vitest config, on `core`, `providers` and `harnesses` (UI and Electron glue are excluded from the floor).
- Mutation: Stryker on `core` and the adapters' pure code, `--incremental` locally, full on CI schedule and before release. Break threshold starts at 70 and rises as the suite matures.
- Lint bans (ESLint with @vitest/eslint-plugin and local rules): tests without assertions (`expect-expect`), snapshot-only tests, mocking the unit under test (`vi.mock` of a module the test file imports as its subject, enforced by a local rule), constant assertions like `expect(true)`, focused and skipped tests, conditional expects.
- Dependency-direction lint from ADR 0003.
- Formatting by Biome.
- TypeScript is pinned to 6.0.3 because it is the newest version that typescript-eslint and Stryker's TypeScript checker both support. Stryker runs with the TypeScript checker on, so mutants that do not typecheck are discarded instead of counted as survivors. Revisit when both support TypeScript 7.

## Consequences
- Small, meaningful test suite with a strong gate, no test-writing for its own sake.
- Slower `verify` because of Stryker; incremental mode keeps local runs reasonable.
- Playwright Electron tests need a display on Linux CI (xvfb).
