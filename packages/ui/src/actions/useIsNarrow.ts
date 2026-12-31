import { type RefObject, useEffect, useState } from "react";

/** The width where `triage.css` changes to its medium layout. */
const MEDIUM = 1200;

/**
 * True when the element is 1200px wide or less. Wrap it around `TriageView`.
 * The overflow menu is drawn in a portal, so a container query cannot reach it.
 */
export function useIsNarrow(ref: RefObject<HTMLElement | null>): boolean {
  const [isNarrow, setIsNarrow] = useState(false);
  useEffect(() => {
    if (!ref.current) return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setIsNarrow(entry.contentRect.width <= MEDIUM);
    });
    observer.observe(ref.current);
    return () => {
      observer.disconnect();
    };
  }, [ref]);
  return isNarrow;
}
