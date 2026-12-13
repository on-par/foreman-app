# 0009. Multi-account profiles

Status: Proposed

## Context
The maintainer uses several accounts at once: work and personal GitHub accounts, and more than one subscription or other harness login. They want to switch quickly and have repos default to the right one. Every harness above isolates its login with a directory (see ADR 0006), and `gh` has `GH_CONFIG_DIR`.

## Decision
- A **Profile** is a named bundle:
  ```ts
  interface Profile {
    id: ProfileId; name: string
    hostAccount: { provider: ProviderId; host: string; configDir: string; login?: string }
    harnessLogins: Partial<Record<HarnessId, { configDir: string }>>
    defaultHarness?: HarnessId
  }
  ```
- Profiles are stored as paths and names only, never credentials. Each config dir lives under the app's data dir (`profiles/<id>/gh`, `.../codex`, `.../opencode` and so on) or points to an existing one the user adopts (for example the default `~/.codex`).
- Top-bar chips show the active profile's GitHub login and default harness; both can be overridden per run.
- Repos and projects map to a default profile (`repoDefaults: Record<RepoRef, ProfileId>`). The mapping is a core function, tested: explicit repo mapping, then owner mapping, then the active profile.
- Switching the active profile changes which account the triage view queries; the PR list is cached per profile so switching is instant and nothing mixes.
- Concurrency limits (ADR 0010) apply per harness login, since a subscription has its own usage limits.
- **A job is pinned to the profile it started with.** The job record stores the profile id at creation. Resume, follow-up turns, pushes, PR creation and any gh calls for that job use that profile even if the user has since switched the active profile. If the profile was removed or signed out, the job stops with a plain message and is not run under another account.
- No cross-profile sharing of credential files, ever (Codex and Grok both warn against it).
- Adding a profile walks through: name, GitHub login via `gh`, harness login(s). For a harness with an interactive login the app shows the exact command with its config-dir variable (for example `CODEX_HOME=<dir> codex login`) and offers to open a terminal; it then calls `detect`. The app does not type or capture credentials.

## Consequences
- Isolation is by directory, so a bad login in one profile cannot affect another.
- Disk and login setup repeats per profile; that is the price of isolation.
- Teams or cloud accounts are not profiles. Foreman Cloud identity is separate (ADR 0015).
