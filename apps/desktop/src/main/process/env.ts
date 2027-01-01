import { delimiter } from "node:path";

/** All a command ever gets from the app's own environment, besides the PATH. */
const inherited = ["HOME", "LANG", "TMPDIR"] as const;

/** The environment of a command: an allow-list, then what the caller adds (ADR 0013). */
export function childEnv(
  parent: NodeJS.ProcessEnv,
  path: readonly string[],
  extra: Readonly<Record<string, string>> = {},
): Record<string, string> {
  const env: Record<string, string> = { PATH: path.join(delimiter) };
  for (const name of inherited) {
    const value = parent[name];
    if (value !== undefined) env[name] = value;
  }
  return { ...env, ...extra };
}
