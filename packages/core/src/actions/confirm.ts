/** How long the user has to answer. */
const CONFIRMATION_MS = 2 * 60_000;

/** Actions that wait for the user's yes, in memory only (ADR 0016). */
export interface Confirmations<T> {
  /** Keeps exactly what the user will confirm, and returns its id. */
  add: (value: T) => string;
  /** The value, once. Null when the id is unknown, used, cancelled or expired. */
  take: (id: string) => T | null;
  cancel: (id: string) => void;
}

export function createConfirmations<T>(
  newId: () => string,
  now: () => number,
): Confirmations<T> {
  const waiting = new Map<string, { value: T; expiresAt: number }>();
  return {
    add: (value) => {
      for (const [id, { expiresAt }] of waiting)
        if (expiresAt <= now()) waiting.delete(id);
      const id = newId();
      waiting.set(id, { value, expiresAt: now() + CONFIRMATION_MS });
      return id;
    },
    take: (id) => {
      const found = waiting.get(id);
      waiting.delete(id);
      return found && found.expiresAt > now() ? found.value : null;
    },
    cancel: (id) => {
      waiting.delete(id);
    },
  };
}
