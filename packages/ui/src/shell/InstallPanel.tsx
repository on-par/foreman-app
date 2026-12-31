import { Button, Link } from "@primer/react";
import { useEffect, useId, useRef } from "react";
import { strings } from "./strings";

/** How to install a harness. The app shows it and never runs it. */
export interface InstallGuide {
  command?: string;
  docsUrl: string;
}

interface InstallPanelProps {
  harness: string;
  guide: InstallGuide;
  /** Writes the text to the clipboard. */
  onCopy: (text: string) => void;
}

export function InstallPanel({ harness, guide, onCopy }: InstallPanelProps) {
  const titleId = useId();
  const copyRef = useRef<HTMLButtonElement>(null);
  const text = guide.command ?? guide.docsUrl;

  // The panel opens below the list, so bring the user to it.
  useEffect(() => {
    copyRef.current?.focus();
  }, []);

  return (
    <section aria-labelledby={titleId} className="fm-install">
      <strong id={titleId}>{strings.installTitle(harness)}</strong>
      <div className="fm-install-row">
        <code className="fm-install-command">{text}</code>
        <Button
          ref={copyRef}
          onClick={() => {
            onCopy(text);
          }}
        >
          {strings.copy}
        </Button>
      </div>
      <p className="fm-install-note">
        {strings.installNote}{" "}
        <Link href={guide.docsUrl} target="_blank" rel="noreferrer">
          {strings.docs}
        </Link>
      </p>
    </section>
  );
}
