# 0017. A thin Foreman Cloud client in this repo

Status: Accepted. Supersedes the parts of ADR 0015 on where the cloud adapter lives and how it connects, and the renderer rule of ADR 0013 for one inbound key.

## Context
ADR 0015 keeps the cloud adapter in the private repo and connects it through the browser and a deep link. Users want to hand work to Foreman Cloud from the public build now. The service has a public MCP endpoint that works with a key the user creates in their own account.

## Decision
- This repo ships a thin client for that endpoint and for nothing else. It holds no entitlement logic, no plan, price or vendor detail, and no private route. Cloud-only features stay in the private repo. Connecting through the browser and a deep link stays the later path (#39).
- **One address.** The main process sends requests to `https://foreman.onpardev.com/api/mcp` only. It follows no redirect, and limits the time and size of every answer. The renderer never calls the service.
- **No SDK.** The endpoint is stateless, so one `fetch` with one JSON-RPC message is enough. An answer can be JSON or an event stream. If the service ever needs a session, revisit this.
- **The tool's own schema decides the arguments.** The client reads `tools/list` and fills in the repository, issue and run under the names declared there. If a tool needs more, or has no place for one of them, the client sends nothing and fails with a typed code. It accepts the usual spellings of fields in answers. Any other shape is a failure, not a guess.
- **The key** comes in once through a password field and `cloud:connect`. The field is emptied on submit, and the key is never in React state. No channel returns it. The main process encrypts it with `safeStorage`, in `<userData>/cloud/session.bin` with mode 0600, after one read with it has succeeded. It refuses when there is no real encryption. On macOS the encryption key is in the login Keychain. The key is decrypted for each call, and is removed from every answer before anything else reads it. Disconnect deletes the file.
- **`cloudRuns`** is `on` when a read with the stored key succeeds, and `locked` otherwise. It is kept in memory, and checked again after an hour and after any failure. The service still decides every request.
- **Writes** go through the action service (ADR 0005, 0016). Starting a run and removing a queue entry always ask for confirmation.
- A refusal shows the service's message and status, and the app adds no explanation. Links in an answer are shown only when they are pull requests on GitHub.

## Consequences
- The public build can use Foreman Cloud without private code, and is still complete without it.
- The service sends no events, so an open Runs view asks again every 30 seconds.
- The client was built without a key, so no call was made to the live service. The names of fields in answers are assumptions until someone checks them with a real key.
- A change of a tool's schema can switch one action off in the app, but cannot make it act on the wrong thing silently.
