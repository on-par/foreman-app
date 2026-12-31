import { LockIcon } from "@primer/octicons-react";
import { AnchoredOverlay, Button } from "@primer/react";
import { type RefObject, useId } from "react";
import { strings } from "./strings";

export interface LockedHintProps {
  open: boolean;
  onClose: () => void;
  /** The hint opens under it, and focus returns to it. */
  anchorRef: RefObject<HTMLElement | null>;
  /** The host's product name. */
  product: string;
  onConnect?: () => void;
}

/** Says why a cloud action is locked, with one next step. */
export function LockedHint({
  open,
  onClose,
  anchorRef,
  product,
  onConnect,
}: LockedHintProps) {
  const titleId = useId();
  return (
    <AnchoredOverlay
      renderAnchor={null}
      anchorRef={anchorRef}
      open={open}
      onClose={onClose}
      align="end"
      width="medium"
      overlayProps={{ role: "dialog", "aria-labelledby": titleId }}
    >
      <div className="fm-locked-hint">
        <strong id={titleId} className="fm-locked-hint-title">
          <LockIcon /> {strings.cloud.title}
        </strong>
        <p>{strings.cloud.hint(product)}</p>
        <div className="fm-locked-hint-buttons">
          {onConnect && (
            <Button className="fm-brand-button" onClick={onConnect}>
              {strings.cloud.connect(product)}
            </Button>
          )}
          <Button variant="invisible" onClick={onClose}>
            {strings.cloud.notNow}
          </Button>
        </div>
      </div>
    </AnchoredOverlay>
  );
}
