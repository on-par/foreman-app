# Foreman

A free, open-source desktop app for triaging pull requests and sending coding agents at your repos, issues and PRs. Works with any agent harness and any number of GitHub accounts. Runs on your own machine; Foreman Cloud is an optional backend for cloud runs.

**Status: planning and scaffolding (M0).** There is nothing to install yet. See [plan.md](plan.md) for the roadmap and the [issues](../../issues) for the work.

## Principles

- Harness agnostic: Codex, OpenCode, Pi, Copilot CLI, Grok Build, Claude Code and others behind one adapter port.
- Multi-account: named profiles, each with its own GitHub and harness logins.
- GitHub's look and feel, through [Primer](https://primer.style/).
- The app never reads or stores your credentials; it uses each CLI's own login.

## Develop

Not scaffolded yet. The plan is `npm install` then `npm run verify`, which is the only check CI runs. See [AGENTS.md](AGENTS.md).

## Docs

[plan.md](plan.md) and the decisions in [docs/adr](docs/adr). Nothing else: tests are the documentation.

## Licence

[MIT](LICENSE)
