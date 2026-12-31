import type { CloudStatus } from "@foreman-app/core";
import { createElement, type ReactNode } from "react";

export interface CloudPanelProps {
  status: CloudStatus;
}

/** Cloud runs. Stub until the cloud client exists, and not reachable before. */
export function CloudPanel({ status }: CloudPanelProps): ReactNode {
  return createElement(
    "section",
    { className: "fm-card fm-empty", "aria-label": "Cloud runs" },
    createElement("h2", null, "Cloud runs"),
    createElement(
      "p",
      { className: "fm-muted" },
      status.connected ? "Connected." : "Not connected.",
    ),
  );
}
