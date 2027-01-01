import {
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { CloudStatus } from "@foreman-app/core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createCloud } from "./service";
import { createVault, type Encryption } from "./vault";

const KEY = "made-up-key-for-tests";
const repo = { owner: "tallgrass", name: "ledger-web" };
const issue = { repo, number: 12 };

interface Call {
  method: string;
  params: { name?: string; arguments?: Record<string, unknown> };
}
type Reply = () => Response | Promise<Response>;

const json = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
const tool = (data: unknown, isError = false): Reply => {
  const text = typeof data === "string" ? data : JSON.stringify(data);
  return () =>
    json({
      jsonrpc: "2.0",
      id: 1,
      result: { isError, content: [{ type: "text", text }] },
    });
};
const schema = (properties: object, required: string[] = []) => ({
  inputSchema: { type: "object", properties, required },
});
const issueSchema = schema(
  { repo: { type: "string" }, issue_number: { type: "integer" } },
  ["repo", "issue_number"],
);
const tools = () => [
  { name: "start_run", ...issueSchema },
  { name: "add_to_queue", ...issueSchema },
  { name: "stop_run", ...schema({ run_id: { type: "string" } }, ["run_id"]) },
  { name: "get_queue", ...schema({ repo: { type: "string" } }, ["repo"]) },
  { name: "list_runs", ...schema({ repo: { type: "string" } }) },
];

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "foreman-cloud-"));
});
afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

function setup(encryption: Partial<Encryption> = {}) {
  const calls: Call[] = [];
  const requests: { url: string; init: RequestInit }[] = [];
  const replies: Record<string, Reply> = {
    "tools/list": () => json({ id: 1, result: { tools: tools() } }),
    list_repositories: tool({ repositories: ["tallgrass/ledger-web"] }),
  };
  const lines: string[] = [];
  const log = (...line: string[]) => void lines.push(line.join(" "));
  const statuses: CloudStatus[] = [];
  const time = { now: 0 };
  const file = join(dir, "cloud", "session.bin");
  const vault = createVault(
    file,
    {
      isEncryptionAvailable: () => true,
      encryptString: (text) => Buffer.from(text).reverse(),
      decryptString: (encrypted) => Buffer.from(encrypted).reverse().toString(),
      ...encryption,
    },
    log,
  );
  const cloud = createCloud({
    vault,
    fetch: async (url, init = {}) => {
      requests.push({ url: url as string, init });
      const call = JSON.parse(init.body as string) as Call;
      calls.push(call);
      const reply = replies[call.params.name ?? call.method];
      if (!reply) throw new TypeError("fetch failed");
      return reply();
    },
    log,
    now: () => time.now,
    onStatus: (status) => statuses.push(status),
  });
  const callsOf = (name: string) =>
    calls.filter(({ params }) => params.name === name);
  return { cloud, file, lines, replies, requests, callsOf, statuses, time };
}

async function connected(encryption?: Partial<Encryption>) {
  const all = setup(encryption);
  expect(await all.cloud.connect(KEY)).toMatchObject({ ok: true });
  return all;
}

describe("the key", () => {
  it("is stored encrypted once the service accepts it, and deleted again", async () => {
    const { cloud, file, requests, statuses } = await connected();

    expect(await cloud.status()).toEqual({ cloudRuns: "on", connected: true });
    expect(readFileSync(file, "utf8")).not.toContain(KEY);
    expect(statSync(file).mode & 0o777).toBe(0o600);
    expect(requests).toHaveLength(1);
    expect(requests[0]).toMatchObject({
      url: "https://foreman.onpardev.com/api/mcp",
      init: { redirect: "manual", headers: { Authorization: `Bearer ${KEY}` } },
    });

    expect(cloud.disconnect()).toEqual({
      cloudRuns: "locked",
      connected: false,
    });
    expect(existsSync(file)).toBe(false);
    expect(await cloud.repositories()).toMatchObject({ ok: false });
    expect(requests).toHaveLength(1);
    expect(statuses.map(({ cloudRuns }) => cloudRuns)).toEqual([
      "on",
      "locked",
    ]);
  });

  it("is not stored when the service refuses it", async () => {
    const { cloud, file, replies } = setup();
    replies.list_repositories = () =>
      json(
        { error: { code: "bad_key", message: "This key has expired." } },
        401,
      );

    expect(await cloud.connect(KEY)).toEqual({
      ok: false,
      failure: {
        status: 401,
        code: "bad_key",
        message: "This key has expired.",
      },
    });
    expect(existsSync(file)).toBe(false);
    expect(await cloud.status()).toEqual({
      cloudRuns: "locked",
      connected: false,
    });
  });

  it.each<[string, Partial<Encryption>]>([
    ["there is no encryption", { isEncryptionAvailable: () => false }],
    [
      "it would be plain text",
      { getSelectedStorageBackend: () => "basic_text" },
    ],
  ])("is neither sent nor stored when %s", async (_, encryption) => {
    const { cloud, file, requests } = setup(encryption);
    expect(await cloud.connect(KEY)).toMatchObject({
      failure: { code: "KEY_NOT_STORED" },
    });
    expect(requests).toEqual([]);
    expect(existsSync(file)).toBe(false);
  });

  it("asks to connect again when it cannot be decrypted", async () => {
    const decryptString = vi.fn(() => {
      throw new Error("denied");
    });
    const { cloud } = await connected({ decryptString });
    expect(await cloud.queue(repo)).toMatchObject({ ok: false });
    await cloud.repositories();
    expect(await cloud.status()).toEqual({
      cloudRuns: "locked",
      connected: false,
    });
    expect(decryptString).toHaveBeenCalledOnce();
  });

  it("never comes back in an answer or a log line", async () => {
    const { cloud, lines, replies } = await connected();
    replies.get_queue = () =>
      json({ error: { code: KEY, message: `Bad key ${KEY}` } }, 403);
    const answer = await cloud.queue(repo);
    await cloud.status();

    expect(answer).toMatchObject({ failure: { message: "Bad key [key]" } });
    expect(JSON.stringify(answer)).not.toContain(KEY);
    expect(lines).toContain("warn cloud.get_queue 403");
    expect(lines.join("\n")).not.toContain(KEY);
  });
});

describe("the status", () => {
  it("is checked again after an hour, and not before", async () => {
    const { cloud, callsOf, time } = await connected();
    time.now = 59 * 60_000;
    await cloud.status();
    expect(callsOf("list_repositories")).toHaveLength(1);
    time.now = 60 * 60_000;
    await Promise.all([cloud.status(), cloud.status()]);
    expect(callsOf("list_repositories")).toHaveLength(2);
  });

  it("is checked at once after a failure, and recovers", async () => {
    const { cloud, replies, statuses, time } = await connected();
    const works = replies.list_repositories;
    delete replies.list_repositories;
    await cloud.queue(repo); // Nothing answers it either.
    await vi.waitFor(() =>
      expect(statuses.at(-1)).toEqual({ cloudRuns: "locked", connected: true }),
    );

    if (works) replies.list_repositories = works;
    time.now = 5 * 60_000;
    expect(await cloud.status()).toEqual({ cloudRuns: "on", connected: true });
  });

  it("stays on when only one request is refused", async () => {
    const { cloud, replies, callsOf, statuses } = await connected();
    replies.start_run = tool(
      { status: 409, code: "busy", message: "A run is already active." },
      true,
    );
    expect(await cloud.startRun(issue)).toEqual({
      ok: false,
      failure: {
        status: 409,
        code: "busy",
        message: "A run is already active.",
      },
    });
    await vi.waitFor(() =>
      expect(callsOf("list_repositories")).toHaveLength(2),
    );
    expect((await cloud.status()).cloudRuns).toBe("on");
    expect(statuses).toHaveLength(1);
  });
});

describe("an answer", () => {
  it("is read from an event stream that stays open", async () => {
    const { cloud, replies } = await connected();
    const result = {
      structuredContent: {
        queue: [{ issue_number: 12, title: "Round totals" }],
      },
      content: [],
    };
    const frames = [
      'event: message\r\ndata: {"method":"notifications/message"}\r\n\r\n',
      `event: message\r\ndata: ${JSON.stringify({ id: 1, result })}\r\n\r\n`,
    ];
    replies.get_queue = () =>
      new Response(
        new ReadableStream({
          start(controller) {
            for (const frame of frames)
              controller.enqueue(new TextEncoder().encode(frame));
          },
        }),
        { headers: { "content-type": "text/event-stream; charset=utf-8" } },
      );
    expect(await cloud.queue(repo)).toEqual({
      ok: true,
      value: { repo, items: [{ issueNumber: 12, title: "Round totals" }] },
    });
  });

  it("gives runs, and only links to pull requests on GitHub", async () => {
    const { cloud, replies } = await connected();
    const run = (id: string, state: string, url?: string) => ({
      id,
      repository: "tallgrass/ledger-web",
      issue: { number: 12, title: "Round totals" },
      status: state,
      started_at: "2026-12-31T10:00:00Z",
      pull_request_url: url,
    });
    const good = "https://github.com/tallgrass/ledger-web/pull/214";
    replies.list_runs = tool({
      runs: [
        run("r1", "in_progress", good),
        run("r2", "succeeded", "javascript:alert(1)"),
        run("r3", "failed", "https://github.com.example.com/a/b/pull/1"),
      ],
    });
    const answer = await cloud.runs({ repo });
    expect(answer).toMatchObject({
      ok: true,
      value: [
        {
          id: "r1",
          repo,
          issueNumber: 12,
          title: "Round totals",
          state: "running",
          startedAt: "2026-12-31T10:00:00.000Z",
          pullRequestUrl: good,
        },
        { state: "succeeded", pullRequestUrl: null },
        { state: "failed", pullRequestUrl: null },
      ],
    });
    expect(await cloud.runs({ repo, state: "failed" })).toMatchObject({
      value: [{ id: "r3" }],
    });
  });

  it("fills in the repository that its runs leave out", async () => {
    const { cloud, replies } = await connected();
    const run = { id: "r1", name: "Nightly", issue: 12, state: "running" };
    replies.list_runs = tool({ runs: [run] });
    expect(await cloud.runs({ repo })).toMatchObject({
      ok: true,
      value: [{ id: "r1", repo }],
    });
  });

  it.each<[string, Reply, string]>([
    ["is a page", () => new Response("<html>"), "UNEXPECTED_ANSWER"],
    ["has no queue in it", tool({ hello: 1 }), "UNEXPECTED_ANSWER"],
    ["has a broken entry", tool({ queue: [{ id: 1 }] }), "UNEXPECTED_ANSWER"],
    [
      "is a redirect",
      () =>
        new Response(null, {
          status: 302,
          headers: { location: "https://example.com" },
        }),
      "REDIRECT",
    ],
    ["is too large", () => new Response("x".repeat(4_000_001)), "TOO_LARGE"],
    [
      "never comes",
      () => Promise.reject(new DOMException("late", "TimeoutError")),
      "TIMEOUT",
    ],
  ])("fails with its own code when it %s", async (_, reply, code) => {
    const { cloud, replies } = await connected();
    replies.get_queue = reply;
    expect(await cloud.queue(repo)).toMatchObject({
      ok: false,
      failure: { code },
    });
  });

  it("shows a refusal in plain text as it is", async () => {
    const { cloud, replies } = await connected();
    replies.stop_run = tool("This run has\n already ended.", true);
    expect(await cloud.stopRun("r1")).toEqual({
      ok: false,
      failure: {
        status: null,
        code: "REFUSED",
        message: "This run has already ended.",
      },
    });
  });
});

describe("a write", () => {
  it.each<[string, object, object]>([
    [
      "one name for the repository",
      issueSchema,
      { repo: "tallgrass/ledger-web", issue_number: 12 },
    ],
    [
      "an owner and a name",
      schema({
        owner: { type: "string" },
        repo: { type: "string" },
        issueNumber: { type: ["integer", "null"] },
      }),
      { owner: "tallgrass", repo: "ledger-web", issueNumber: 12 },
    ],
    [
      "an address",
      schema({ issue_url: { type: "string" } }),
      { issue_url: "https://github.com/tallgrass/ledger-web/issues/12" },
    ],
  ])("fits a tool that takes %s", async (_, inputSchema, sent) => {
    const { cloud, replies, callsOf } = await connected();
    replies["tools/list"] = () =>
      json({ result: { tools: [{ name: "start_run", ...inputSchema }] } });
    replies.start_run = tool("Started.");

    expect(await cloud.startRun(issue)).toEqual({ ok: true, value: null });
    expect(callsOf("start_run").map(({ params }) => params.arguments)).toEqual([
      sent,
    ]);
  });

  it.each<[string, object]>([
    [
      "needs something the app does not know",
      schema(
        {
          repo: { type: "string" },
          issue: { type: "integer" },
          branch: { type: "string" },
        },
        ["branch"],
      ),
    ],
    ["has no place for the issue", schema({ repo: { type: "string" } })],
  ])("is never sent to a tool that %s", async (_, inputSchema) => {
    const { cloud, replies, callsOf } = await connected();
    replies["tools/list"] = () =>
      json({ result: { tools: [{ name: "start_run", ...inputSchema }] } });

    expect(await cloud.startRun(issue)).toMatchObject({
      failure: { code: "UNEXPECTED_TOOL" },
    });
    expect(callsOf("start_run")).toEqual([]);
  });
});
