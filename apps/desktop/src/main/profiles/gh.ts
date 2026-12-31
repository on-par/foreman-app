import { homedir } from "node:os";
import { isAbsolute, join } from "node:path";
import type { ProcessSpec } from "@foreman-app/core";

export const HOST = "github.com";

/** `gh` with the login in `configDir`. A profile never uses another one. */
export const gh = (
  configDir: string,
  args: readonly string[],
): ProcessSpec => ({
  bin: "gh",
  args,
  env: { GH_CONFIG_DIR: configDir, GH_PROMPT_DISABLED: "1" },
});

/** Where the user's own `gh` keeps its login (`gh help environment`). */
export function defaultGhConfigDir(
  env: NodeJS.ProcessEnv,
  home = homedir(),
): string {
  const { GH_CONFIG_DIR: own, XDG_CONFIG_HOME: xdg } = env;
  if (own && isAbsolute(own)) return own;
  return join(xdg && isAbsolute(xdg) ? xdg : join(home, ".config"), "gh");
}

/** Whether `gh` failed because it could not reach GitHub. */
export const isNetworkError = (text: string) =>
  /dial tcp|no such host|connection re(fused|set)|network is unreachable|time(d )?out|TLS handshake|\bEOF\b/i.test(
    text,
  );
