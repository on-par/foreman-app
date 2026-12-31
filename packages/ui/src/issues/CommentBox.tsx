import type { ActionResult } from "@foreman-app/core";
import { PaperclipIcon } from "@primer/octicons-react";
import { Button, Textarea } from "@primer/react";
import { useId, useState } from "react";
import { strings } from "./strings";
import { FailureNote, useSubmit } from "./useSubmit";

export interface CommentBoxProps {
  onComment: (body: string) => Promise<ActionResult>;
  /** Without it there is no Attach files button. */
  onAttach?: () => void;
}

export function CommentBox({ onComment, onAttach }: CommentBoxProps) {
  const headingId = useId();
  const [body, setBody] = useState("");
  const { isPending, failure, submit } = useSubmit(() => onComment(body));
  const text = strings.comment;

  return (
    <section className="fm-card" aria-labelledby={headingId}>
      <h2 id={headingId} className="fm-issue-card-heading">
        {text.heading}
      </h2>
      <div className="fm-comment">
        <Textarea
          block
          rows={2}
          resize="vertical"
          aria-label={text.placeholder}
          placeholder={text.placeholder}
          // What is typed while a comment is sent would be lost with it.
          disabled={isPending}
          value={body}
          onChange={({ target }) => setBody(target.value)}
        />
        <FailureNote failure={failure} />
        <div className="fm-filter-row">
          {onAttach && (
            <>
              <Button leadingVisual={PaperclipIcon} onClick={onAttach}>
                {text.attach}
              </Button>
              <span className="fm-muted fm-small">{text.attachLimit}</span>
            </>
          )}
          <div className="fm-push">
            <Button
              disabled={body.trim() === ""}
              loading={isPending}
              onClick={() => void submit(() => setBody(""))}
            >
              {text.submit}
            </Button>
          </div>
        </div>
      </div>
    </section>
  );
}
