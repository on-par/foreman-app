import type { HarnessId } from "../harness";
import type { Profile } from "./model";

/**
 * Jobs with the same key share one harness login, and so its usage limits (ADR
 * 0009). Two profiles that adopted the same login get the same key.
 */
export function concurrencyKey(
  { harnessLogins }: Pick<Profile, "harnessLogins">,
  harness: HarnessId,
): string {
  return `${harness}:${harnessLogins[harness]?.configDir ?? "default"}`;
}
