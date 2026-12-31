import { Label } from "@primer/react";
import type { ReactNode } from "react";

export type Tone =
  | "neutral"
  | "outline"
  | "strong"
  | "danger"
  | "attention"
  | "success"
  | "info"
  | "accent";

/** A tinted Primer label: the shape behind reasons, reviewers, roles and runs. */
export function Chip({
  tone,
  icon,
  children,
}: {
  tone: Tone;
  icon?: ReactNode;
  children: ReactNode;
}) {
  return (
    <Label className={`fm-chip fm-chip-${tone}`}>
      {icon}
      <span className="fm-truncate">{children}</span>
    </Label>
  );
}
