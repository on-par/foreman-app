import { CheckIcon, InfoIcon } from "@primer/octicons-react";
import { ActionMenu } from "@primer/react";
import { type ReactElement, type ReactNode, useId } from "react";

interface PillMenuProps {
  pill: ReactElement;
  heading: string;
  subheading?: string;
  children: ReactNode;
}

/**
 * A menu under a top bar pill. Primer's menu closes on any outside press, so
 * two of these are never open together.
 */
export function PillMenu({
  pill,
  heading,
  subheading,
  children,
}: PillMenuProps) {
  const headingId = useId();
  return (
    <ActionMenu>
      <ActionMenu.Anchor>{pill}</ActionMenu.Anchor>
      <ActionMenu.Overlay
        align="end"
        width="medium"
        aria-labelledby={headingId}
      >
        <div className="fm-menu">
          <div className="fm-menu-header">
            <span id={headingId} className="fm-menu-heading">
              {heading}
            </span>
            {subheading}
          </div>
          {children}
        </div>
      </ActionMenu.Overlay>
    </ActionMenu>
  );
}

/** Marks a row as the one choice in its menu, with a check when active. */
export const choiceProps = (active: boolean) => ({
  role: "menuitemradio" as const,
  "aria-checked": active,
  className: active ? "fm-menu-active" : undefined,
});

/** Goes inside a TrailingVisual, which Primer needs as a direct child. */
export function RowEnd({
  active,
  children,
}: {
  active: boolean;
  children?: ReactNode;
}) {
  return (
    <span className="fm-menu-end">
      {children}
      {active && <CheckIcon className="fm-menu-check" />}
    </span>
  );
}

export function MenuNote({ children }: { children: ReactNode }) {
  return (
    <p className="fm-menu-note">
      <InfoIcon />
      <span>{children}</span>
    </p>
  );
}
