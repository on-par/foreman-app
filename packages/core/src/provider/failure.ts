import type { Log } from "../log";
import type { Outcome } from "./outcome";

/** Why a host could not answer. The adapter maps the host's own errors to it. */
export type ProviderFailure =
  | { code: "notInstalled" | "notLoggedIn" | "network" | "failed" }
  /** `url` is where the user authorises the organization, when the host says. */
  | { code: "ssoRequired"; url: string | null }
  /** `retryAt` is ISO 8601. */
  | { code: "rateLimited"; retryAt: string };

/** What every provider port rejects with, so its answers stay plain values. */
export class ProviderError extends Error {
  readonly code: ProviderFailure["code"];

  constructor(readonly failure: ProviderFailure) {
    super(failure.code);
    this.name = "ProviderError";
    this.code = failure.code;
  }
}

/** Turns a provider's expected failure into a value. Any other error is a bug. */
export async function providerOutcome<T>(
  work: Promise<T>,
  log: Log,
  id: string,
): Promise<Outcome<T, ProviderFailure>> {
  try {
    return { ok: true, value: await work };
  } catch (error) {
    if (!(error instanceof ProviderError)) throw error;
    log("warn", id, error.code);
    return { ok: false, failure: error.failure };
  }
}
