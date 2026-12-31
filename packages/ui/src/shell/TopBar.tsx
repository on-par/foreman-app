import "./shell.css";
import {
  BellIcon,
  CommentDiscussionIcon,
  GearIcon,
  OrganizationIcon,
} from "@primer/octicons-react";
import { IconButton, VisuallyHidden } from "@primer/react";
import type { ReactNode, Ref } from "react";
import { Pill } from "./Pill";
import { strings } from "./strings";

/** A button without a handler is not shown. */
export interface TopBarProps {
  brand: ReactNode;
  org?: string;
  /** Turns the organization name into a button. */
  onSwitchOrg?: () => void;
  jobsUnread?: number;
  onOpenJobs?: () => void;
  /** Lets the jobs menu open under the bell and give focus back to it. */
  jobsButtonRef?: Ref<HTMLButtonElement>;
  onOpenChat?: () => void;
  onOpenSettings?: () => void;
  /** The account switchers and the harness picker. */
  children?: ReactNode;
}

export function TopBar({
  brand,
  org,
  onSwitchOrg,
  jobsUnread = 0,
  onOpenJobs,
  jobsButtonRef,
  onOpenChat,
  onOpenSettings,
  children,
}: TopBarProps) {
  return (
    <header className="fm-topbar">
      <div className="fm-topbar-brand">{brand}</div>
      {org &&
        (onSwitchOrg ? (
          <Pill
            name={strings.organization}
            icon={OrganizationIcon}
            onClick={onSwitchOrg}
          >
            {org}
          </Pill>
        ) : (
          <span className="fm-topbar-org">
            <OrganizationIcon />
            <VisuallyHidden>{strings.organization}:</VisuallyHidden> {org}
          </span>
        ))}
      <div className="fm-topbar-end">
        {onOpenJobs && (
          <span className="fm-topbar-bell">
            <IconButton
              ref={jobsButtonRef}
              variant="invisible"
              icon={BellIcon}
              aria-label={strings.jobs(jobsUnread)}
              onClick={onOpenJobs}
            />
            {jobsUnread > 0 && (
              <span aria-hidden className="fm-topbar-badge">
                {jobsUnread}
              </span>
            )}
          </span>
        )}
        {onOpenChat && (
          <IconButton
            variant="invisible"
            icon={CommentDiscussionIcon}
            aria-label={strings.agentChat}
            onClick={onOpenChat}
          />
        )}
        {onOpenSettings && (
          <IconButton
            variant="invisible"
            icon={GearIcon}
            aria-label={strings.settings}
            onClick={onOpenSettings}
          />
        )}
        {children}
      </div>
    </header>
  );
}
