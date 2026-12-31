import { useEffect, useEffectEvent, useRef } from "react";
import { errorCode, log } from "../../shared/log";

/**
 * Loads on mount, again when `key` changes, and when the returned function is
 * called. Only the newest answer counts, so a slow one never undoes a later one.
 */
export function useLoad<T>(
  id: string,
  key: string,
  load: () => Promise<T>,
  onLoaded: (result: T) => void,
): () => void {
  const newest = useRef(0);
  const run = () => {
    const request = ++newest.current;
    load().then(
      (result) => {
        if (request === newest.current) onLoaded(result);
      },
      (error: unknown) => log("warn", id, errorCode(error)),
    );
  };
  const start = useEffectEvent(run);
  useEffect(() => {
    start();
    return () => {
      newest.current++;
    };
  }, [key]);
  return run;
}
