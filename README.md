# Foreman

A free, open-source desktop app for triaging pull requests and sending coding agents at your repos, issues and PRs. Works with any agent harness and any number of GitHub accounts. Runs on your own machine; Foreman Cloud is an optional backend for cloud runs.

**Status: early development.** There is no release to download yet, but you can build the Mac app yourself. See [plan.md](plan.md) for the roadmap and the [issues](../../issues) for the work.

## Principles

- Harness agnostic: Codex, OpenCode, Pi, Copilot CLI, Grok Build, Claude Code and others behind one adapter port.
- Multi-account: named profiles, each with its own GitHub and harness logins.
- GitHub's look and feel, through [Primer](https://primer.style/).
- The app never reads or stores your credentials; it uses each CLI's own login.

## Install on a Mac

You need an Apple Silicon Mac with macOS 13 or later, Node 26 and the [GitHub CLI](https://cli.github.com) (`gh`).

1. Run `npm install`, then `npm run package:mac`.
2. Open the `.dmg` in `apps/desktop/dist` and drag Foreman to Applications.
3. Open Foreman. The first start can take about half a minute, while macOS scans the app.

The app has no Apple certificate yet ([ADR 0018](docs/adr/0018-macos-packaging.md)), so macOS blocks a copy that came from another computer. To allow it:

1. Open Foreman, then close the warning.
2. Go to System Settings > Privacy & Security and select **Open Anyway** next to the message about Foreman.
3. Confirm. macOS asks only once for each build.

Only do this for a copy from someone you trust. If something goes wrong, look in `~/Library/Logs/Foreman/main.log`.

## Develop

`npm install`, then `npm run dev` for the app and `npm run verify` for the only check CI runs. In development, `#/fixtures` is the app on made-up data and `#/gallery` shows its parts. See [AGENTS.md](AGENTS.md).

## Docs

[plan.md](plan.md) and the decisions in [docs/adr](docs/adr). Nothing else: tests are the documentation.

## Licence

[MIT](LICENSE)
