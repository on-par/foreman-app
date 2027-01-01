import type { Log } from "@foreman-app/core";
import type { z } from "zod";
import { errorCode } from "../../shared/log";

/** A stored value, or null when this version of the app cannot use it. */
export function readJson<T>(
  json: unknown,
  schema: z.ZodType<T>,
  log: Log,
  id: string,
): T | null {
  try {
    return schema.parse(JSON.parse(String(json)));
  } catch (error) {
    log("warn", id, errorCode(error));
    return null;
  }
}
