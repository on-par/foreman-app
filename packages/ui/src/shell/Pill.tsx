import { ChevronDownIcon, type Icon } from "@primer/octicons-react";
import { VisuallyHidden } from "@primer/react";
import type { ComponentPropsWithRef, ReactNode } from "react";

interface PillProps extends ComponentPropsWithRef<"button"> {
  /** Says what the pill switches. Read out before the visible text. */
  name: string;
  icon: Icon;
  dot?: ReactNode;
}

/** A rounded top bar button that opens a menu. */
export function Pill({
  name,
  icon: PillIcon,
  dot,
  children,
  className = "",
  ...props
}: PillProps) {
  return (
    <button type="button" className={`fm-pill ${className}`} {...props}>
      {dot}
      <PillIcon />
      <VisuallyHidden>{name}:</VisuallyHidden>{" "}
      <span className="fm-pill-text">{children}</span>
      <ChevronDownIcon />
    </button>
  );
}
