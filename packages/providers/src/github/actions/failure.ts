import type { ActionFailure, ProviderFailure } from "@foreman-app/core";
import type { GhResult } from "../gh/runner";

const headMoved = /head branch was modified/i;
const notPermitted =
  /does not have the correct permissions|resource not accessible by|must have \w+ (rights|access)/i;

/** For a check before the write, which has no words from GitHub. */
export const fromProvider = ({ code }: ProviderFailure): ActionFailure => ({
  // Also the login of another account, which must not write.
  code:
    code === "notLoggedIn" || code === "ssoRequired"
      ? "notPermitted"
      : "failed",
});

/** For the write itself. What GitHub says is passed on as it is. */
export function fromGh({
  failure,
  refusal,
}: Extract<GhResult, { ok: false }>): ActionFailure {
  if (headMoved.test(refusal)) return { code: "headMoved" };
  if (notPermitted.test(refusal)) return { code: "notPermitted" };
  if (failure.code === "notLoggedIn" || failure.code === "network")
    return fromProvider(failure);
  return refusal ? { code: "refused", reason: refusal } : fromProvider(failure);
}
