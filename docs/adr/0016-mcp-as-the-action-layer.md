# 0016. MCP as the action layer for agents

Status: Proposed

## Context
The product needs visibility plus actions "through an agent or MCP, or by clicking". The agent chat panel is read-only by default, with a setting to let chat take actions (for example updating branches behind main). MCP is an open JSON-RPC protocol for exposing tools and data to LLM apps; the TypeScript SDK is @modelcontextprotocol/sdk 1.32.2 (MIT). Spec: https://modelcontextprotocol.io/specification/latest.

## Decision
- The app runs a local MCP server (loopback only, or stdio per run) that exposes the same operations as the UI, by calling the one action service (ADR 0005). Read tools: list PRs, get PR, list checks, list issues, list jobs. Write tools: update branch, mark ready, request review, comment, queue a job, squash-merge a PR (ADR 0007, same `--match-head-commit` guard as the button), close a PR or issue.
- Harnesses started by the app get this server injected into their MCP configuration for that run only, using each harness's own mechanism, verified per harness when its adapter is written. Harnesses without MCP support get a read-only context snapshot instead.
- **Enforcement is in the main process, through the shared action catalog (ADR 0005).** Every action, whether from a click, the chat panel or an MCP tool call, goes through the same action service, which checks the actor, the setting and the confirmation policy. Chat runs are read-only unless the "let chat take actions" setting is on; job runs get only the tools their job type needs. The renderer and the model cannot grant themselves permission.
- **Always confirm**, whatever the actor or auto-approval setting: merge, closing a PR or issue, posting comments or reviews, starting cloud runs, and any delete. The confirmation is created and checked by the main process and shown as a card listing exactly what will change; nothing runs before the user confirms. Other write actions (for example update branch) need confirmation unless the user has enabled auto-approval for that action and the actor is allowed to use it.
- The server authenticates each harness with a per-run random token held in memory, never written to disk or logs.
- Third-party MCP servers (Linear, Jira, ADO) are not proxied by the app in v1; harnesses use their own configured servers. Provider adapters are the app's own integration path.

## Consequences
- One implementation of each action; UI, chat and agents cannot drift apart.
- A local server is an attack surface: loopback, per-run tokens and tool allow-lists are required, with a security review before M4 ships.
- Scheduled to M4, after jobs and chat exist.
