import type { AgentEvent } from "@foreman-app/core";

type Fields = Readonly<Record<string, unknown>>;

const isFields = (value: unknown): value is Fields =>
  typeof value === "object" && value !== null;

const text = (value: unknown): string | undefined =>
  typeof value === "string" && value !== "" ? value : undefined;

const number = (value: unknown): number | undefined =>
  typeof value === "number" ? value : undefined;

function toFields(line: string): Fields {
  try {
    const parsed: unknown = JSON.parse(line);
    return isFields(parsed) ? parsed : {};
  } catch {
    return {}; // The caller keeps the line as raw.
  }
}

/** The blocks of an `assistant` or a `user` message. */
function blocks({ message }: Fields): Fields[] {
  const content: unknown = isFields(message) ? message.content : undefined;
  return Array.isArray(content) ? content.filter(isFields) : [];
}

function fromSystem(fields: Fields): AgentEvent[] {
  const sessionId = text(fields.session_id);
  if (fields.subtype === "init" && sessionId)
    return [{ t: "session", sessionId }];
  const id = text(fields.tool_use_id);
  if (fields.subtype === "permission_denied" && id) {
    const reason = text(fields.decision_reason) ?? text(fields.message);
    const tool = text(fields.tool_name) ?? "Tool";
    return [{ t: "permission", id, detail: `${tool}: ${reason ?? "denied"}` }];
  }
  return [];
}

function fromAssistant(block: Fields): AgentEvent[] {
  const message = text(block.text);
  if (block.type === "text" && message)
    return [{ t: "message", text: message }];
  const id = text(block.id);
  const name = text(block.name);
  if (block.type === "tool_use" && id && name)
    return [{ t: "tool", id, name, phase: "start" }];
  return [];
}

function fromUser(block: Fields): AgentEvent[] {
  const id = text(block.tool_use_id);
  if (block.type !== "tool_result" || !id) return [];
  // The CLI names the tool only where it starts. The id ties the two together.
  return [
    { t: "tool", id, name: "", phase: "end", ok: block.is_error !== true },
  ];
}

const tokenCounts = [
  "input_tokens",
  "cache_creation_input_tokens",
  "cache_read_input_tokens",
  "output_tokens",
];

function fromResult(fields: Fields): AgentEvent[] {
  const { usage, errors, subtype } = fields;
  // A failed sign-in or a usage limit is a `success` with `is_error`.
  const ok = subtype === "success" && fields.is_error === false;
  const reasons = Array.isArray(errors) ? errors.filter(text).join("\n") : "";
  const summary =
    text(fields.result) ??
    text(reasons) ??
    (ok
      ? undefined
      : `Claude Code stopped before it finished (${text(subtype) ?? "unknown"}).`);
  return [
    {
      t: "usage",
      tokens: isFields(usage)
        ? tokenCounts.reduce((sum, key) => sum + (number(usage[key]) ?? 0), 0)
        : undefined,
      costUsd: number(fields.total_cost_usd),
    },
    { t: "done", status: ok ? "ok" : "error", summary },
  ];
}

function toEvents(fields: Fields): AgentEvent[] {
  switch (fields.type) {
    case "system":
      return fromSystem(fields);
    case "assistant":
      return blocks(fields).flatMap(fromAssistant);
    case "user":
      return blocks(fields).flatMap(fromUser);
    case "result":
      return fromResult(fields);
    default:
      return [];
  }
}

/** One line of `--output-format stream-json`. */
export function parseClaudeLine(line: string): AgentEvent[] {
  const events = toEvents(toFields(line));
  return events.length > 0 ? events : [{ t: "raw", line }];
}
