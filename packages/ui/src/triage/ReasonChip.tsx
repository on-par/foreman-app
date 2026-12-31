import type { Reason, TriageRow } from "@foreman-app/core";
import { CheckIcon, XIcon } from "@primer/octicons-react";
import type { ReactNode } from "react";
import { Chip, type Tone } from "./Chip";
import { strings } from "./strings";

export interface ReasonChipProps {
  tone: Tone;
  icon?: ReactNode;
  text: string;
}

const cross = <XIcon size={12} />;

/** Reasons that the PR's own facts below do not already show. */
const byReason: Partial<Record<Reason, ReasonChipProps>> = {
  reviewRequested: { tone: "attention", text: strings.chips.reviewRequested },
  newCommits: { tone: "attention", text: strings.chips.newCommits },
  changesRequested: { tone: "attention", text: strings.chips.changesRequested },
  unresolvedThreads: {
    tone: "attention",
    text: strings.chips.unresolvedThreads,
  },
  stale: { tone: "attention", text: strings.chips.stale },
  readyToMerge: {
    tone: "success",
    icon: <CheckIcon size={12} />,
    text: strings.chips.readyToMerge,
  },
};

/** Why the row is in its group, most serious first. */
export function reasonChips({ pr, reason }: TriageRow): ReasonChipProps[] {
  const chips: ReasonChipProps[] = [];
  if (pr.requiredChecks === "failing")
    chips.push({
      tone: "danger",
      icon: cross,
      text: strings.chips.checksFailing,
    });
  if (pr.mergeState === "conflict")
    chips.push({
      tone: "danger",
      icon: cross,
      text: strings.chips.mergeConflict,
    });
  const own = byReason[reason];
  if (own) chips.push(own);
  if (pr.mergeState === "behind")
    chips.push({
      tone: "attention",
      text: strings.chips.behind(pr.behindBy, pr.baseBranch),
    });
  if (pr.optionalChecks === "failing")
    chips.push({ tone: "neutral", text: strings.chips.optionalChecksFailing });
  return chips;
}

export function ReasonChip({ tone, icon, text }: ReasonChipProps) {
  return (
    <Chip tone={tone} icon={icon}>
      {text}
    </Chip>
  );
}
