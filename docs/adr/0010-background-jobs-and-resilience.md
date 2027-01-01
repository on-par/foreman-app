# 0010. Background job runner and resilience

Status: Accepted

## Context
Jobs (resolve PR comments, code review, implement an issue) run for minutes, must survive the laptop sleeping or the app restarting, accept follow-up turns, be reorderable, and run in several lanes. Runs execute on the user's device now and on Foreman Cloud later, behind one interface.

## Decision
- `JobRunner` port in core: `submit(job)`, `cancel(id)`, `followUp(id, text)`, `events(id)`, `list()`. Desktop implements it with local processes; Foreman Cloud implements it later.
- Job state machine (pure, in core): `queued → running → (needs_input | succeeded | failed | cancelled)`, plus `interrupted` set on restart. Every transition is persisted before it takes effect.
- **Local runs have no separate check phase.** A local run ends when the harness finishes and the PR is open (`succeeded`); the user then reviews the PR on GitHub. The app does not run tests, CI checks or a verify step on the run's behalf, and there is no checking state in the local state machine. UI copy says this, for example "Run finished, PR opened. Review the PR." Cloud runs (`RunInfo.where = "cloud"`) keep whatever Foreman Cloud does and may report their own stages.
- A job is pinned to the profile it started with (ADR 0009): the profile id is part of the job record and is used for every harness and gh call the job makes, including resume.
- **Job types:** Implement (an issue becomes a PR that closes it), Resolve comments, Code review, and **Fix** for PRs in the Broken group. Fix has two triggers, failing checks and merge conflicts: it reads the failing check logs through `gh`, or merges the base branch into the PR branch (no rebase, no force-push), lets the harness fix, and pushes to the same PR branch. It never merges the PR and ends at the push, with no separate check phase; the user reviews. Fix is the primary action on Broken rows, with a generic "Send agent" picker as the secondary. Tracked in #42.
- Each run gets an append-only event log (raw harness lines plus normalised events) in SQLite or a per-run file (ADR 0011). The UI renders from the log, so a restart loses nothing already seen.
- Workspace per run: its own checkout that borrows objects from a managed local clone. It is not a git worktree: an agent can write to a worktree's shared git directory, and so plant hooks or config that the app's own git would run. It is never the user's own working tree. One writer per worktree. The agent commits; the app pushes a branch and opens a PR that closes the issue. The app never force-pushes, and a job never merges: merging is a separate, user-confirmed action (ADR 0007).
- Resume: on startup, runs left `running` become `interrupted`. "Resume" starts the harness again with its stored session id (`--resume`, `exec resume`, `--session`) and a short continue prompt. Follow-up turns use the same path.
- Sleep and wake: hold `powerSaveBlocker` (prevent-app-suspension) while a run is active; on the `powerMonitor` resume event, check that child processes are alive and reconcile.
- Queue and lanes: the queue has an explicit order (reorderable); the scheduler (`nextRunnable`, pure, tested) starts jobs when a lane is free, respecting per-harness-login limits and one-writer-per-worktree. Default lanes: 2, configurable.
- Heartbeats and timeouts: a run with no output for a configured time is flagged, not killed.
- Detached supervisor processes (so runs outlive the app) are not in v1. If resume proves too lossy, reconsider in a new ADR.
- `RunInfo.where` stays `"local" | "cloud"`. Local is the primary case.

## Consequences
- Restart is recoverable and honest: an interrupted run says so and can resume.
- Quitting the app stops local runs. The UI warns before quit when runs are active.
- The same job model and events serve cloud runs, so the bell and queue panel do not care where a run lives.
