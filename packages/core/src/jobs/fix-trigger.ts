import type { NormalizedPR } from "../model";
import type { FixTrigger } from "./model";

/**
 * What Fix has to solve first, or null when nothing is broken. Checks cannot run
 * on a conflict, so that goes first.
 */
export function fixTrigger({
  mergeState,
  requiredChecks,
  optionalChecks,
}: Pick<
  NormalizedPR,
  "mergeState" | "requiredChecks" | "optionalChecks"
>): FixTrigger | null {
  if (mergeState === "conflict") return "mergeConflict";
  return requiredChecks === "failing" || optionalChecks === "failing"
    ? "checksFailing"
    : null;
}
