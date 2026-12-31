/** An answer that can fail in expected ways. A throw means a bug. */
export type Outcome<T, F> = { ok: true; value: T } | { ok: false; failure: F };
