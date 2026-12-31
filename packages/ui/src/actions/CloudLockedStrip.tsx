import type { Capabilities } from "@foreman-app/core";
import { LockIcon } from "@primer/octicons-react";
import { Button } from "@primer/react";
import { strings } from "./strings";

/** Draws nothing unless cloud runs are locked. */
export function CloudLockedStrip({
  capabilities,
  product,
  onConnect,
}: {
  capabilities: Capabilities;
  /** The host's product name. */
  product: string;
  onConnect?: () => void;
}) {
  if (capabilities.cloudRuns !== "locked") return null;
  return (
    <section className="fm-locked-strip" aria-label={strings.cloud.title}>
      <LockIcon />
      <span>{strings.cloud.needsAccount(product)}</span>
      {onConnect && (
        <Button variant="invisible" onClick={onConnect}>
          {strings.cloud.connect(product)}
        </Button>
      )}
    </section>
  );
}
