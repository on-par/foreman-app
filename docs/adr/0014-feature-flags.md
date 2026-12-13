# 0014. Feature flags

Status: Proposed

## Context
The maintainer's standard for products like this is feature flags: ship flagged off, enable per user, then per group. This product is a public, open-source desktop app. A hosted flag service would need a key shipped in client code and a network call at start, contributors could not use it, and desktop users update on their own schedule. Server-side rollout control matters mainly for the hosted web product, where the same standard applies in its own repo.

## Decision
- In the desktop app, flags are local and typed: a `flags` module in core with defaults, overridable by a settings screen (for early adopters) and by an environment variable in development. Unfinished features ship behind a flag that defaults to off.
- No hosted flag service in the desktop app for v1. Cloud capability is a different thing: `capabilities.cloudRuns` comes from the Foreman Cloud handshake (ADR 0015), not from a flag service.
- Revisit when we need a staged rollout to real users that settings cannot give. A hosted service with a client-side SDK can then sit behind the same `flags` module without touching call sites.
- Delete a flag when its feature is stable.

## Consequences
- No third-party dependency, no key in the public repo, works offline.
- No per-user remote kill switch for the desktop app. Mitigated by small releases and the update mechanism (to be designed with packaging).
