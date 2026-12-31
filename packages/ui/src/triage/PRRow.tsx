import type { TriageRow } from "@foreman-app/core";
import {
  CommentIcon,
  type Icon,
  MarkGithubIcon,
  OrganizationIcon,
  PersonIcon,
  StarFillIcon,
  StarIcon,
} from "@primer/octicons-react";
import { Checkbox, Label, Link, LinkButton } from "@primer/react";
import type { ReactNode } from "react";
import { Chip } from "./Chip";
import { ReasonChip, reasonChips } from "./ReasonChip";
import { ReviewerStack } from "./ReviewerStack";
import { RowMenu, type RowMenuItem } from "./RowMenu";
import { RunBadge } from "./RunBadge";
import { StatusDot, statusOf } from "./StatusDot";
import { strings } from "./strings";

/** Facts about the viewer's access that a PR itself does not carry. */
export type RoleNote = "everyone" | "collaborator" | "favoriteRepo";

const noteIcons: Record<RoleNote, Icon> = {
  everyone: OrganizationIcon,
  collaborator: PersonIcon,
  favoriteRepo: StarIcon,
};

export interface PRRowProps {
  row: TriageRow;
  now: Date;
  isSelected: boolean;
  /** `extend` is true when Shift was held, to select a range. */
  onSelect: (checked: boolean, extend: boolean) => void;
  onToggleFavorite: () => void;
  menuItems: readonly RowMenuItem[];
  /** Replaces the default primary action, a link to GitHub. */
  actions?: ReactNode;
  roleNotes?: readonly RoleNote[];
}

export function PRRow({
  row,
  now,
  isSelected,
  onSelect,
  onToggleFavorite,
  menuItems,
  actions,
  roleNotes = [],
}: PRRowProps) {
  const { pr, role, isFavorite } = row;
  const branch = `${pr.headBranch} → ${pr.baseBranch} · ${strings.row.by(pr.author.login)}`;
  const Star = isFavorite ? StarFillIcon : StarIcon;
  return (
    <li className="fm-row fm-columns">
      <div className="fm-cell-select">
        <Checkbox
          aria-label={strings.select(pr.title)}
          checked={isSelected}
          onChange={({ target, nativeEvent }) =>
            onSelect(
              target.checked,
              nativeEvent instanceof MouseEvent && nativeEvent.shiftKey,
            )
          }
        />
      </div>

      <div className="fm-cell-repo fm-muted">
        <MarkGithubIcon />
        <span
          className="fm-truncate"
          title={`${pr.repo.owner}/${pr.repo.name}`}
        >
          {pr.repo.name}
        </span>
        <span>#{pr.number}</span>
        <button
          type="button"
          className="fm-star"
          aria-label={`${strings.menu.favorite} ${pr.title}`}
          aria-pressed={isFavorite}
          onClick={onToggleFavorite}
        >
          <Star />
        </button>
      </div>

      <div className="fm-cell-title">
        {pr.isDraft && <Label variant="secondary">{strings.row.draft}</Label>}
        <Link
          className="fm-title"
          href={pr.url}
          target="_blank"
          rel="noreferrer"
        >
          {pr.title}
        </Link>
      </div>

      <div className="fm-cell-branch">
        <span className="fm-branch fm-truncate" title={branch}>
          {branch}
        </span>
        <span className="fm-additions">+{pr.additions}</span>
        <span className="fm-deletions">−{pr.deletions}</span>
      </div>

      <div className="fm-cell-chips">
        {reasonChips(row).map((chip) => (
          <ReasonChip key={chip.text} {...chip} />
        ))}
      </div>

      <div className="fm-cell-role fm-stack">
        {role !== "none" && (
          <Chip tone={role === "author" ? "strong" : "neutral"}>
            {strings.row[role]}
          </Chip>
        )}
        {roleNotes.map((note) => {
          const NoteIcon = noteIcons[note];
          return (
            <span key={note} className="fm-role-note fm-muted">
              <NoteIcon size={12} /> {strings.row[note]}
            </span>
          );
        })}
      </div>

      <div className="fm-cell-reviewers">
        <ReviewerStack reviewers={pr.reviewers} />
      </div>

      <div className="fm-cell-state">
        <div className="fm-cell-status fm-stack">
          <span className="fm-status-line fm-muted">
            <StatusDot status={statusOf(row)} />
            <span
              className="fm-comments"
              role="img"
              aria-label={strings.row.comments(pr.commentCount)}
            >
              <CommentIcon /> {pr.commentCount}
            </span>
          </span>
          {pr.latestRun && <RunBadge run={pr.latestRun} now={now} />}
        </div>
        <time className="fm-cell-updated fm-muted" dateTime={pr.updatedAt}>
          {strings.row.ago(now.getTime() - Date.parse(pr.updatedAt))}
        </time>
      </div>

      <div className="fm-cell-actions">
        {actions ?? (
          <LinkButton href={pr.url} target="_blank" rel="noreferrer">
            {strings.menu.open}
          </LinkButton>
        )}
        <RowMenu title={pr.title} items={menuItems} />
      </div>
    </li>
  );
}
