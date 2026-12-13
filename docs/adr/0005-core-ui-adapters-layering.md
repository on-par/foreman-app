# 0005. Layering: core, ui, adapters, ports

Status: Proposed

## Context
The same triage logic and screens must run in the desktop app now and in Foreman web later, with different data sources and capabilities. The maintainer's standards are YAGNI, DRY, behaviour tests only, and strong types over tests.

## Decision
- `packages/core`: pure TypeScript, no I/O, no React, no Electron, no Node APIs. It holds the domain model and logic, all behaviour-tested:
  - PR role and status classification and triage grouping (one function, `classify(pr, viewer)`, fed normalised data; desktop and web always agree),
  - triage view-model (tabs, sort, search, stat filter, mutes, "show more"),
  - job and queue model and the scheduler (`nextRunnable(queue, lanes, profiles)`),
  - account and profile model,
  - the port interfaces.
- `packages/ui`: Primer-based presentational React. Props in, callbacks out.
- Ports, defined in core: `ProviderAdapter` (ADR 0007), `HarnessAdapter` (ADR 0006), `JobRunner` (ADR 0010), `UiStateStore`, `ProfileStore`, `CloudClient` (ADR 0015).
- Adapters implement ports and live outside core: `packages/providers`, `packages/harnesses`, and host-specific code in `apps/desktop` (process spawning, SQLite, safeStorage, IPC). Foreman web later supplies server adapters in the private repo and reuses core and ui.
- The renderer talks to the main process only through a typed IPC that mirrors the ports. The renderer holds no credentials.
- One **action catalog** in core lists every action with its kind (read or write), its confirmation policy and the actor kinds allowed (click, chat, job). The desktop main process runs a single action service over that catalog and is the only place actions execute and are authorised. UI buttons, agent chat and the MCP server (ADR 0016) all call it, so no caller can skip the rules. The renderer never decides whether an action is allowed.
- Normalised types are the only types the UI sees. Provider-specific shapes (GraphQL nodes, CLI event JSON) are mapped at the adapter edge and never leak.

## Consequences
- Logic is testable without Electron, a network or a CLI.
- A little ceremony (ports) up front, justified by the second host being a stated requirement.
- Lint (dependency rules in ADR 0003) keeps the layers honest.
