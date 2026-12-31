/** An agent run linked to a PR by a stored reference (ADR 0010). */
export type RunInfo = {
  id: string;
  where: "local" | "cloud";
} & (
  | { state: "queued"; position: number }
  | { state: "running"; startedAt: string }
  | {
      /** `blocked` means the run is waiting for an answer from the user. */
      state: "blocked" | "succeeded" | "failed" | "cancelled" | "interrupted";
    }
);
