import type { CloudFailure } from "@foreman-app/core";
import { XCircleFillIcon } from "@primer/octicons-react";
import { Button, Dialog, FormControl, TextInput } from "@primer/react";
import { type SubmitEvent, useRef, useState } from "react";
import { FocusOrigin } from "../FocusOrigin";
import { strings } from "./strings";

/**
 * Asks for a key. It is only ever in the field: the field is not controlled, and
 * is emptied as soon as the key is handed over (ADR 0017).
 */
export function ConnectDialog({
  product,
  onConnect,
  onClose,
}: {
  product: string;
  /** Null when it worked. */
  onConnect: (key: string) => Promise<CloudFailure | null>;
  onClose: () => void;
}) {
  const originRef = useRef<HTMLElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const [isPending, setIsPending] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const submit = async (event: SubmitEvent) => {
    event.preventDefault();
    if (!field.current || isPending) return;
    const key = field.current.value.trim();
    field.current.value = "";
    if (!/^[\x21-\x7e]{1,4096}$/.test(key)) {
      setProblem(strings.keyInvalid);
      return;
    }
    setProblem(null);
    setIsPending(true);
    try {
      const failure = await onConnect(key);
      if (failure) setProblem(strings.failure(failure));
      else onClose();
    } finally {
      setIsPending(false);
    }
  };

  return (
    <Dialog
      title={strings.connect(product)}
      onClose={onClose}
      returnFocusRef={originRef}
      initialFocusRef={field}
    >
      <FocusOrigin target={originRef} />
      <form className="fm-cloud-form" onSubmit={(event) => void submit(event)}>
        <p>{strings.keyHelp(product)}</p>
        <FormControl>
          <FormControl.Label>{strings.keyLabel}</FormControl.Label>
          <TextInput
            ref={field}
            type="password"
            block
            autoComplete="off"
            spellCheck={false}
          />
          <FormControl.Caption>{strings.keyPrivacy}</FormControl.Caption>
        </FormControl>
        {problem && (
          <p role="alert" className="fm-action-error">
            <XCircleFillIcon /> {problem}
          </p>
        )}
        <div className="fm-cloud-actions">
          <Button onClick={onClose}>{strings.cancel}</Button>
          <Button
            type="submit"
            variant="primary"
            loading={isPending}
            loadingAnnouncement={strings.connecting}
          >
            {strings.connectSubmit}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
