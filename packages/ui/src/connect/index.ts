import type { ToolStatus } from "@foreman-app/core";
import { createElement, type ReactNode } from "react";

export interface ConnectPanelProps {
  /** Null while it is not known. */
  gh: ToolStatus | null;
}

/** Asks for a GitHub account. Stub until the connect flow exists. */
export function ConnectPanel({ gh }: ConnectPanelProps): ReactNode {
  return createElement(
    "section",
    { className: "fm-card fm-empty", "aria-label": "Connect GitHub" },
    createElement("h2", null, "Connect GitHub"),
    createElement(
      "p",
      { className: "fm-muted" },
      gh?.installed === false
        ? "Install the GitHub CLI to see your pull requests here."
        : "Connect a GitHub account to see your pull requests here.",
    ),
  );
}
