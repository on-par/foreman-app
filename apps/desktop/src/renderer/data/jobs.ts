import type { JobSummary } from "@foreman-app/core";

export interface JobsData {
  jobs: readonly JobSummary[];
  markAllRead: () => void;
}

const stub: JobsData = { jobs: [], markAllRead: () => {} };

/** The background jobs of every profile. Stub: there are none. */
export const useJobs = (): JobsData => stub;
