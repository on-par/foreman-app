import type { Reviewer } from "@foreman-app/core";
import { HubotIcon, PersonIcon } from "@primer/octicons-react";
import { Chip } from "./Chip";
import { strings } from "./strings";

export function ReviewerStack({
  reviewers,
}: {
  reviewers: readonly Reviewer[];
}) {
  if (reviewers.length === 0)
    return <span className="fm-muted">{strings.row.noReviewers}</span>;
  return (
    <ul className="fm-list fm-stack" aria-label={strings.columns.reviewers}>
      {reviewers.map(({ login, isBot }) => (
        <li key={login}>
          <Chip
            tone="info"
            icon={
              isBot ? (
                <HubotIcon size={12} aria-label={strings.row.bot} />
              ) : (
                <PersonIcon size={12} />
              )
            }
          >
            {login}
          </Chip>
        </li>
      ))}
    </ul>
  );
}
