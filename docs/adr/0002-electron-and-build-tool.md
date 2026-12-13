# 0002. Electron with electron-vite

Status: Accepted

## Context
The maintainer wants a desktop app now (macOS first), with phone and iPad later. The app spawns local CLIs, reads the OS keychain, and renders a React UI, so it needs Node in the main process. Versions found on 2026-12-13: Electron 45.7.0 (Node 24.23.0, Chromium 156; released 2026-12-09; Electron supports the latest three majors), electron-vite 6.0.0 (Vite ^6, ^7 or ^8), Electron Forge 8.0.1, electron-builder 26.18.0, Vite 8.4.2, React 19.3.1, **TypeScript 6.0.3**, Node 26.15.0 LTS (bundles npm 11.21.3).
TypeScript 7.0.2 is the newest release but is not adopted: typescript-eslint 8.75.0 declares TypeScript <6.1.0 and Stryker's TypeScript checker does not work with TypeScript 7. TypeScript 6.0.3 is the newest version both support. Other pins were re-checked against it: none of Electron, electron-vite, Vite, Vitest 5.1.2, Playwright 1.66.0, Stryker 10.1.1, Primer, React, zod 4.6.7 or the MCP SDK declare a TypeScript peer range that excludes 6.0, and @vitest/eslint-plugin 1.6.28 requires TypeScript >=6.0.0.
Sources: https://www.electronjs.org/docs/latest/tutorial/electron-timelines, https://releases.electronjs.org/releases.json, https://www.npmjs.com/package/electron-vite, https://www.npmjs.com/package/typescript-eslint

## Decision
- Electron 45, tracked on the latest stable major (upgrade within one release of a new major).
- electron-vite 6 for dev server, HMR and build of main, preload and renderer with one Vite 8 config.
- TypeScript is pinned to 6.0.3 for typecheck, lint and mutation testing. Revisit when typescript-eslint and Stryker's checker support 7.
- macOS first: the first signed and notarised build is macOS. CI also builds Linux and Windows; those builds stay unsigned until someone needs them.
- Packaging, signing and updates are deferred past M4. A later ADR chooses between Electron Forge 8 and electron-builder 26. Do not add either now.
- Hardened baseline from day one: `contextIsolation` on, `sandbox` on, no Node in the renderer, a strict CSP, a typed and validated IPC surface (zod 4), Electron Fuses set at package time.
- Tooling runs on Node 26 LTS. Electron's main process runs on the Node it embeds (24.23.0 today), so `@types/node` for main-process code tracks 24. Anything that touches Node APIs in the main process is covered by the Playwright Electron test, not only by unit tests.
- Renderer code is plain Vite + React 19; it must not import from Electron or Node, so it can later run in Foreman web.

## Consequences
- One config, fast dev loop, no webpack.
- electron-vite is a smaller project than Forge; if it stalls we can move the three Vite builds under Forge's Vite plugin without touching app code.
- The Node mismatch (26 tooling, 24 runtime) is a known risk, bounded by the e2e test.
- Staying on TypeScript 6.0.3 means missing TypeScript 7's speed until the tools catch up.
