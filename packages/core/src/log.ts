/** One line per event. Never pass a message body, token or config path. */
export type Log = (
  level: "debug" | "warn" | "error",
  id: string,
  code: string,
) => void;
