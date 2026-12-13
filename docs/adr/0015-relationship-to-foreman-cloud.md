# 0015. Relationship to Foreman Cloud

Status: Accepted

## Context
This app is the free, open-source Foreman desktop client. Foreman Cloud is a separate, optional hosted service that adds cloud runs, containers and automation. The repo is public: nothing about the commercial side (plans, prices, vendors, hosting, infrastructure, internal service names) belongs here.

## Decision
- The app is complete without Foreman Cloud: triage, actions, local harness runs, queue and chat all work offline from the cloud.
- Cloud is one more adapter set behind existing ports: a `JobRunner` that runs jobs remotely, and a `CloudClient` port for connection and capabilities:
  ```ts
  interface CloudClient {
    connect(): Promise<void>            // opens the system browser; returns through a deep link
    capabilities(): Promise<{ cloudRuns: "on" | "locked" | "absent" }>
    disconnect(): Promise<void>
  }
  ```
- The UI receives `capabilities.cloudRuns` as a prop. `absent`: nothing cloud-related is drawn. `locked`: one quiet strip and one menu item ("Connect Foreman"), never a locked primary button. `on`: queue strip, "Fix in cloud", cloud runs in the queue panel.
- The handshake runs after "Connect Foreman", is cached in memory for the session and rechecked at most hourly. If it fails or was never made, the value is `locked` when a cloud adapter is built in and `absent` otherwise. Entitlement is decided by the cloud service, never by client code.
- The cloud adapter implementation, and every cloud-only feature, lives in the private repo and is loaded through a capability-gated extension point; the public build contains the ports and the locked and absent UI only.
- Cloud sessions use the same `safeStorage` rules as any token (ADR 0013).
- Foreman web reuses `core` and `ui` with server adapters. A run from either place maps to a PR by an explicit reference carried in the run record.
- **Foreman web consumes `core` and `ui` straight from git, not from npm.** npm cannot install a subdirectory of a git repo as a dependency, so the private repo adds this repo as a git submodule pinned to a tag or commit, and lists `<submodule>/packages/core` and `<submodule>/packages/ui` in its own workspaces. Both packages export TypeScript source (ADR 0003), so the consumer's bundler compiles them and no publish or build step exists. Upgrading is a submodule bump reviewed like any dependency bump. Breaking a port or a component prop is a breaking change for that consumer: say so in the PR.

## Consequences
- A fork of the public repo gets a fully working local product and no cloud code.
- No npm scope or publishing pipeline is needed. The cost is submodule discipline in the private repo.
- The public API surface of the ports becomes a compatibility commitment; keep them small.
- Cloud-only UI states (queue strip, connect prompt copy) are in the public package as presentational components with no cloud logic. That is intended.
