import type { Log } from "@foreman-app/core";

/** What the id and code of a log line may be, so neither can carry a message. */
export const logToken = /^[\w.:-]{1,80}$/;

const sinks: Log[] = [];

/** Also sends every later line to `sink`, which must not throw. */
export function addLogSink(sink: Log): void {
  sinks.push(sink);
}

/** One line per event. Never pass a message body, token or config path. */
export const log: Log = (level, id, code) => {
  console[level](`${level} ${id} ${code}`);
  for (const sink of sinks) sink(level, id, code);
};

/** A short, safe code for an unknown thrown value. */
export function errorCode(error: unknown): string {
  if (!(error instanceof Error)) return "UNKNOWN";
  const code =
    "code" in error && typeof error.code === "string" ? error.code : error.name;
  return logToken.test(code) ? code : "UNKNOWN";
}
