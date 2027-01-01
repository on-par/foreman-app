import { type AgentEvent, maskSecrets } from "@foreman-app/core";

/** Shorter values, such as "1", are in every text and are never a secret. */
const MIN_VALUE = 8;
const MAX_TEXT = 20_000;

/** `user:password@` in an address, and what follows `Authorization`. */
const inAddress = /(https?:\/\/)[^\s/@]+@/gi;
const inHeader =
  /(authorization["']?\s*[:=]\s*["']?(?:(?:bearer|basic|token)\s+)?)[^\s"'\\]+/gi;

/**
 * Takes secrets out of an event before it is kept (ADR 0013): whatever has the
 * shape of a token, and every value of the run's environment.
 */
export function createScrub(env: Readonly<Record<string, string>>) {
  // A longer value first, because it can contain a shorter one.
  const values = Object.values(env)
    .filter((value) => value.length >= MIN_VALUE)
    .sort((a, b) => b.length - a.length);
  const scrub = (text: string) => {
    let clean = text;
    for (const value of values) clean = clean.replaceAll(value, "[removed]");
    clean = maskSecrets(clean)
      .replace(inAddress, "$1[removed]@")
      .replace(inHeader, "$1[removed]");
    return clean.length > MAX_TEXT ? `${clean.slice(0, MAX_TEXT)}…` : clean;
  };
  return (event: AgentEvent) =>
    Object.fromEntries(
      Object.entries(event).map(([key, value]: [string, unknown]) => [
        key,
        typeof value === "string" ? scrub(value) : value,
      ]),
    ) as AgentEvent;
}
