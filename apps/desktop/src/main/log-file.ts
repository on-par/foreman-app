import { appendFileSync, mkdirSync, renameSync, statSync } from "node:fs";
import { dirname } from "node:path";
import type { Log } from "@foreman-app/core";
import { errorCode } from "../shared/log";

const MAX_BYTES = 1_000_000;

/**
 * Writes log lines to a file, because a packaged app has no console. A full file
 * becomes `<file>.1`, which replaces the one before. It writes synchronously, so
 * the line before a crash is kept, and it never throws.
 */
export function createLogFile(file: string, maxBytes = MAX_BYTES): Log {
  let size: number | undefined;
  let hasWarned = false;
  return (level, id, code) => {
    const line = `${level} ${id} ${code}\n`;
    const bytes = Buffer.byteLength(line);
    try {
      if (size === undefined) {
        mkdirSync(dirname(file), { recursive: true });
        size = statSync(file, { throwIfNoEntry: false })?.size ?? 0;
      }
      if (size > 0 && size + bytes > maxBytes) {
        renameSync(file, `${file}.1`);
        size = 0;
      }
      appendFileSync(file, line);
      size += bytes;
    } catch (error) {
      // Not through `log`, which would come straight back here.
      if (!hasWarned) console.warn(`warn log.file ${errorCode(error)}`);
      hasWarned = true;
    }
  };
}
