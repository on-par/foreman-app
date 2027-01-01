import type { CloudFailure, CloudOutcome, Log } from "@foreman-app/core";
import { z } from "zod";
import { errorCode } from "../../shared/log";

/** The only address the key is ever sent to (ADR 0017). */
const ENDPOINT = "https://foreman.onpardev.com/api/mcp";
const TIMEOUT_MS = 30_000;
const MAX_BYTES = 4_000_000;
const MAX_MESSAGE = 500;

/** What the app itself says, when there is no message from the service. */
const ownMessages = {
  NETWORK: "Foreman did not answer. Check your connection, then try again.",
  TIMEOUT: "Foreman did not answer in time. Check the lists before you retry.",
  TOO_LARGE: "Foreman sent an answer that is too large to read.",
  REDIRECT: "Foreman sent the app to another address, so the app stopped.",
  UNEXPECTED_ANSWER: "Foreman sent an answer that this app cannot read.",
  UNEXPECTED_TOOL: "Foreman no longer offers this in a way the app knows.",
  NOT_CONNECTED: "No key is stored. Connect Foreman first.",
  KEY_NOT_STORED:
    "This computer cannot store the key safely, so it was not saved.",
  REFUSED: "Foreman refused the request.",
};

export function ownFailure(
  code: keyof typeof ownMessages,
  status: number | null = null,
): { ok: false; failure: CloudFailure } {
  return { ok: false, failure: { status, code, message: ownMessages[code] } };
}

/** For the log. Never the service's own code, which could hold anything. */
export const logCode = ({ status, code }: CloudFailure): string =>
  String(status ?? (Object.hasOwn(ownMessages, code) ? code : "REFUSED"));

/** Text from the service, safe to show: one line, and not too long. */
const clean = (text: string) =>
  text
    .replace(/[\p{Cc}\p{Cf}\s]+/gu, " ")
    .trim()
    .slice(0, MAX_MESSAGE);

const refusalDetails = z.object({
  status: z.int().min(100).max(599).optional().catch(undefined),
  code: z.union([z.string(), z.number()]).optional().catch(undefined),
  message: z.string().optional().catch(undefined),
});

/** The service's own status, code and message, from wherever it put them. */
function refusal(
  answer: unknown,
  httpStatus: number | null,
): { ok: false; failure: CloudFailure } {
  const outer = refusalDetails.safeParse(answer).data;
  const error =
    typeof answer === "object" && answer !== null && "error" in answer
      ? answer.error
      : undefined;
  const inner = refusalDetails.safeParse(error).data;
  const message = clean(
    inner?.message ??
      outer?.message ??
      [error, answer].find((each) => typeof each === "string") ??
      "",
  );
  const status = inner?.status ?? outer?.status ?? httpStatus;
  return {
    ok: false,
    failure: {
      status,
      code: clean(String(inner?.code ?? outer?.code ?? "REFUSED")),
      message: message || ownFailure("REFUSED").failure.message,
    },
  };
}

function parseJson(text: string): { value: unknown } | null {
  try {
    return { value: JSON.parse(text) };
  } catch {
    return null; // The caller reports text that is not JSON.
  }
}

const rpcAnswer = z.union([
  z.object({ error: z.looseObject({ message: z.string() }) }),
  z.object({ result: z.looseObject({}) }),
]);

/** The data of each complete event of an event stream. */
const streamEvents = (text: string): string[] =>
  text
    .replace(/\r\n?/g, "\n")
    .split("\n\n")
    .slice(0, -1)
    .map((event) =>
      event
        .split("\n")
        .filter((line) => line.startsWith("data:"))
        .map((line) => line.slice("data:".length).trimStart())
        .join("\n"),
    );

/** The answer in an event stream, past any notification before it. */
function answerInStream(text: string) {
  for (const data of streamEvents(text)) {
    const answer = rpcAnswer.safeParse(parseJson(data)?.value).data;
    if (answer) return answer;
  }
  return undefined;
}

/** Null when it is longer than the limit. Stops early once `isComplete`. */
async function readText(
  response: Response,
  isComplete: (text: string) => boolean,
): Promise<string | null> {
  if (!response.body) return "";
  const body = response.body as ReadableStream<Uint8Array<ArrayBuffer>>;
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let text = "";
  let bytes = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return text + decoder.decode();
    bytes += value.byteLength;
    text += decoder.decode(value, { stream: true });
    const isTooLong = bytes > MAX_BYTES;
    if (!isTooLong && !isComplete(text)) continue;
    await reader.cancel();
    return isTooLong ? null : text;
  }
}

/** Sends one JSON-RPC request with this key. */
export type Mcp = (
  key: string,
  method: "tools/list" | "tools/call",
  params: object,
) => Promise<CloudOutcome<Record<string, unknown>>>;

/** One stateless HTTP request for each call, and no more than that. */
export function createMcp(fetch: typeof globalThis.fetch): Mcp {
  let lastId = 0;
  return async (key, method, params) => {
    const response = await fetch(ENDPOINT, {
      method: "POST",
      redirect: "manual",
      credentials: "omit",
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: {
        Accept: "application/json, text/event-stream",
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: ++lastId, method, params }),
    });
    const { status } = response;
    if (status >= 300 && status < 400) {
      await response.body?.cancel();
      return ownFailure("REDIRECT", status);
    }
    const isStream = /^text\/event-stream\b/i.test(
      response.headers.get("content-type") ?? "",
    );
    const raw = await readText(
      response,
      (text) => isStream && answerInStream(text) !== undefined,
    );
    if (raw === null) return ownFailure("TOO_LARGE", status);
    // Whatever the service repeats, the key goes no further than this.
    const text = raw.replaceAll(key, "[key]");

    const json = isStream ? null : parseJson(text);
    if (!response.ok) return refusal(json?.value, status);
    const answer = isStream
      ? answerInStream(text)
      : rpcAnswer.safeParse(json?.value).data;
    if (!answer) return ownFailure("UNEXPECTED_ANSWER", status);
    return "error" in answer
      ? refusal(answer, null)
      : { ok: true, value: answer.result };
  };
}

/** Turns a request that got no answer into a value. */
export function withFailures(mcp: Mcp, log: Log): Mcp {
  return async (...request) => {
    try {
      return await mcp(...request);
    } catch (error) {
      const code = errorCode(error);
      log("warn", "cloud.call", code);
      return ownFailure(code === "TimeoutError" ? "TIMEOUT" : "NETWORK");
    }
  };
}

const toolResult = z.object({
  isError: z.boolean().optional(),
  structuredContent: z.looseObject({}).optional(),
  content: z.array(z.looseObject({ text: z.string().optional() })).optional(),
});

/** What a tool answered: its data, or its refusal. */
export function readToolResult(result: unknown): CloudOutcome<unknown> {
  const { data } = toolResult.safeParse(result);
  if (!data) return ownFailure("UNEXPECTED_ANSWER");
  const text = data.content?.find((part) => part.text !== undefined)?.text;
  const value =
    data.structuredContent ?? (text && (parseJson(text)?.value ?? text));
  return data.isError ? refusal(value, null) : { ok: true, value };
}
