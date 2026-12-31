export type Log = (
  level: "debug" | "warn" | "error",
  id: string,
  code: string,
) => void;

/** One line per event. Never pass a message body, token or config path. */
export const log: Log = (level, id, code) => {
  console[level](`${level} ${id} ${code}`);
};

/** A short, safe code for an unknown thrown value. */
export function errorCode(error: unknown): string {
  if (!(error instanceof Error)) return "UNKNOWN";
  return "code" in error && typeof error.code === "string"
    ? error.code
    : error.name;
}
