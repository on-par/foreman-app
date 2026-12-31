import { Dialog } from "@primer/react";
import { useState } from "react";
import { type Intent, keymap } from "./keymap";
import { strings } from "./strings";

export interface ShortcutDialogProps {
  onClose: () => void;
  /** Shortcuts the host gave no handler, so the list leaves them out. */
  unavailable?: readonly Intent[];
}

export function ShortcutDialog({
  onClose,
  unavailable = [],
}: ShortcutDialogProps) {
  // Primer also saves this, but forgets it when StrictMode reruns its effects.
  const [returnFocusRef] = useState(() => ({
    current: document.activeElement as HTMLElement | null,
  }));
  return (
    <Dialog
      title={strings.dialogTitle}
      width="medium"
      onClose={onClose}
      returnFocusRef={returnFocusRef}
    >
      <dl className="fm-shortcuts">
        {[...keymap]
          .filter(([, intent]) => !unavailable.includes(intent))
          .map(([key, intent]) => (
            <div key={key}>
              <dt>
                <kbd>{strings.keyNames[key] ?? key}</kbd>
              </dt>
              <dd>{strings.shortcuts[intent]}</dd>
            </div>
          ))}
      </dl>
    </Dialog>
  );
}
