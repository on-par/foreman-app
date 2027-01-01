import type { CloudFailure, CloudOutcome } from "@foreman-app/core";
import { useEffect, useEffectEvent, useRef, useState } from "react";

/**
 * Reads again when `key` changes. The last answer stays while the same thing is
 * read once more, and a slow answer never undoes a later one.
 */
export function useRead<T>(
  key: string | null,
  read: () => Promise<CloudOutcome<T>>,
) {
  const [answer, setAnswer] = useState<{
    key: string;
    value: T | null;
    failure: CloudFailure | null;
  } | null>(null);
  const newest = useRef(0);

  const run = async () => {
    const turn = ++newest.current;
    if (key === null) return;
    const outcome = await read();
    if (turn !== newest.current) return;
    setAnswer((last) =>
      outcome.ok
        ? { key, value: outcome.value, failure: null }
        : {
            key,
            value: last?.key === key ? last.value : null,
            failure: outcome.failure,
          },
    );
  };
  const start = useEffectEvent(run);
  useEffect(() => {
    void start();
    return () => {
      newest.current++;
    };
  }, [key]);

  const shown = answer?.key === key ? answer : null;
  return {
    value: shown?.value ?? null,
    failure: shown?.failure ?? null,
    reload: () => void run(),
  };
}
