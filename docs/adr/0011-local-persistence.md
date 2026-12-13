# 0011. Local persistence: SQLite through node:sqlite

Status: Proposed

## Context
The app persists profiles, favorites, mutes, collapsed groups, the job queue, run logs and cached PR lists. Needs transactions and crash safety. Electron 45 embeds Node 24.23.0, whose `node:sqlite` is at stability "release candidate" (1.2), needing no native rebuild. better-sqlite3 13.2.0 is the alternative and needs an Electron rebuild.
Sources: https://nodejs.org/api/sqlite.html, https://releases.electronjs.org/releases.json

## Decision
- One SQLite database in the app's data dir, opened only by the main process, WAL mode, schema migrations as numbered SQL files applied at startup in a transaction.
- Use `node:sqlite` behind a small repository layer (plain SQL, no ORM; YAGNI). If a gap appears, swap the driver for better-sqlite3 behind the same layer.
- Tables, initially: `profiles`, `ui_state` (favorites, mutes, collapsed groups, keyed by profile), `pr_cache`, `jobs`, `job_events`, `settings`.
- `UiStateStore` (core port) is implemented over `ui_state`. In the desktop app, UI state (favorites, mutes, collapsed groups) is local only and kept per profile, so switching profiles switches them. Another host, such as Foreman web, may implement the same port differently.
- Large run logs stay in SQLite until size is a measured problem; then move bodies to per-run files and keep an index row.
- No secrets in the database. Ever.

## Consequences
- Simple, inspectable, one file to back up.
- An RC-stability API is a risk, contained by the repository layer and a migration test that runs on the real Electron runtime.
