import type { CloudPanelProps } from "@foreman-app/ui";

/** `panel.status.cloudRuns` decides whether the app shows cloud runs at all. */
export interface CloudData {
  panel: CloudPanelProps;
}

const stub: CloudData = {
  panel: { status: { cloudRuns: "absent", connected: false } },
};

/** The connection to Foreman Cloud. Stub: absent. */
export const useCloud = (): CloudData => stub;
