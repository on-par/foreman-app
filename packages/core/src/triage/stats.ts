import type { NormalizedPR, Viewer } from "../model";
import { classify, isReadyToMerge, isStale } from "./classify";

export type StatName =
  "all" | "ready" | "attention" | "awaiting" | "draft" | "stale";

/** `broken` is the part of `attention` that is Broken. */
export type Stats = Record<StatName | "broken", number>;

export function matchesStat(
  stat: StatName,
  pr: NormalizedPR,
  viewer: Viewer,
  now: Date,
): boolean {
  switch (stat) {
    case "all":
      return true;
    case "ready":
      return isReadyToMerge(pr);
    case "attention":
      return classify(pr, viewer, now).group !== "quiet";
    case "awaiting":
      return (
        !pr.isDraft &&
        (pr.reviewDecision === "reviewRequired" || pr.reviewDecision === "none")
      );
    case "draft":
      return pr.isDraft;
    case "stale":
      return isStale(pr, now);
  }
}

export function countStats(
  prs: readonly NormalizedPR[],
  viewer: Viewer,
  now: Date,
): Stats {
  const count = (stat: StatName) =>
    prs.filter((pr) => matchesStat(stat, pr, viewer, now)).length;
  return {
    all: count("all"),
    ready: count("ready"),
    attention: count("attention"),
    broken: prs.filter((pr) => classify(pr, viewer, now).group === "broken")
      .length,
    awaiting: count("awaiting"),
    draft: count("draft"),
    stale: count("stale"),
  };
}

/** Selecting the selected card again clears the filter. */
export function toggleStat(current: StatName, clicked: StatName): StatName {
  return current === clicked ? "all" : clicked;
}
