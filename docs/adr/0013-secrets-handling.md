# 0013. Secrets handling

Status: Proposed

## Context
Agents (human and AI) work on this repo, and the app runs other agents that hold logins. Standing rule: agents never create, read or copy secret values. The repo is public. Electron's `safeStorage` encrypts with the OS keychain on macOS and Windows; on Linux it uses kwallet or libsecret, and with no secret store it falls back to a hardcoded plaintext password (`getSelectedStorageBackend()` returns `basic_text`).
Source: https://www.electronjs.org/docs/latest/api/safe-storage

## Decision
- v1 stores no secrets. GitHub and harness logins stay in each CLI's own store, in the profile's config dir (ADR 0008, 0009).
- When the app must store a token (GitHub App user tokens, Foreman Cloud session), it uses `safeStorage` in the main process only, writes the encrypted blob to the data dir, and refuses to store when the backend is `basic_text`.
- Tokens never reach the renderer, logs, run events, crash reports, issues or PRs. Event logs are filtered before persistence for known token shapes and environment values; harness environments are built from an allow-list, not the parent environment.
- The app passes a harness only its profile's config-dir variables. It never passes API keys it holds, because it holds none.
- Repo rules: no secret values in code, tests, fixtures or CI logs; fixtures are scrubbed; CI uses no repo secrets for `verify`. Agents working on the repo are told in AGENTS.md to stop and ask rather than read or create any secret.
- Secret scanning and push protection are enabled on the repo.

## Consequences
- Smaller attack surface; the cost is dependence on each CLI's own storage and on `gh` being present.
- Linux users without a secret store cannot use features that need stored tokens.
