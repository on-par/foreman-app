import type { ActionFailure, ActionResult } from "@foreman-app/core";
import { XCircleFillIcon } from "@primer/octicons-react";
import { useState } from "react";
import { strings } from "./strings";

/** Follows one action from the click to its result. */
export function useSubmit(action: () => Promise<ActionResult>) {
  const [isPending, setIsPending] = useState(false);
  const [failure, setFailure] = useState<ActionFailure | null>(null);

  const submit = async (onSuccess: () => void) => {
    setIsPending(true);
    setFailure(null);
    try {
      const result = await action();
      if (result.ok) onSuccess();
      else setFailure(result.failure);
    } finally {
      setIsPending(false);
    }
  };
  return { isPending, failure, submit };
}

export function FailureNote({ failure }: { failure: ActionFailure | null }) {
  return (
    failure && (
      <p role="alert" className="fm-action-error">
        <XCircleFillIcon /> {strings.failure(failure)}
      </p>
    )
  );
}
