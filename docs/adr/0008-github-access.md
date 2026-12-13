# 0008. GitHub access: gh CLI first, GitHub App later

Status: Proposed

## Context
Options for authenticating to GitHub from a desktop app: (a) the user's `gh` CLI, (b) an OAuth app with device flow, (c) a GitHub App with device flow. GitHub prefers GitHub Apps (fine-grained permissions, per-repo install, short-lived tokens) over OAuth apps. From 2027-01-05 newly registered GitHub Apps and OAuth apps only get expiring user tokens (8 hours, refresh token six months). Standing rule: agents never read or store secret values.
Sources: https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/differences-between-github-apps-and-oauth-apps, https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/authorizing-oauth-apps, https://cli.github.com/manual/gh_help_environment

## Decision
- v1 uses the user's `gh` CLI: `gh api graphql` for reads, `gh api` and `gh pr` for actions. The app never sees the token; `gh` owns it in its own config dir.
- One `GH_CONFIG_DIR` per profile (ADR 0009). We do not use `gh auth switch`, which changes global state and races with other windows and runs. Sign-in is `gh`'s own device flow per profile: the app runs `gh auth login --web --scopes workflow` with the profile's config dir and shows the one-time code and URL in the app. The scopes are `repo`, `read:org` and `workflow` (`gh` always requests its own minimum, which already includes `repo` and `read:org`, so only `workflow` is added). A profile can also adopt the user's existing default gh config dir.
- If `gh` is missing (not on PATH, or `gh --version` fails), the connect screen shows its install command or docs link. The app never runs an installer.
- Later, add a GitHub App with device flow for users without `gh` and for Foreman web. Its user tokens are stored with Electron `safeStorage` (ADR 0013), refreshed before expiry. Server adapters in Foreman web use installation tokens.
- OAuth app is rejected: its scopes are coarse (`repo` grants everything).
- Scopes in v1: `repo`, `read:org`, `workflow` (the last for re-running Actions and updating workflow files). The later GitHub App requests the minimum permissions per feature.

## Consequences
- Zero token handling in v1, and multi-account works through config dirs.
- Each refresh spawns a process (about one per minute while focused). Acceptable; measure in M1.
- Users must have `gh` installed until the GitHub App lands.
- We inherit gh's behaviour and error messages; map the common ones (not logged in, SSO needs authorisation, rate limited) to the UI states.
