import { type RefObject, useEffect } from "react";

/**
 * Remembers what had focus before the dialog it is in. Its effect runs after a
 * closing overflow menu gives focus back to its button, and before the dialog
 * takes it.
 */
export function FocusOrigin({
  target,
}: {
  target: RefObject<HTMLElement | null>;
}) {
  useEffect(() => {
    if (document.activeElement instanceof HTMLElement)
      target.current ??= document.activeElement;
  }, [target]);
  return null;
}
