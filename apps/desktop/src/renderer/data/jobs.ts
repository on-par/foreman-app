import type { JobSummary } from "@foreman-app/core";
import { useEffect, useState } from "react";
import { errorCode, log } from "../../shared/log";

export interface JobsData {
  jobs: readonly JobSummary[];
  cancel: (id: string) => void;
  markAllRead: () => void;
}

const warn = (id: string) => (error: unknown) =>
  log("warn", id, errorCode(error));

/** The background jobs of every profile. */
export function useJobs(): JobsData {
  const [jobs, setJobs] = useState<readonly JobSummary[]>([]);

  useEffect(() => {
    const unsubscribe = window.foreman.on("jobs:changed", setJobs);
    window.foreman.invoke("jobs:list").then(setJobs, warn("jobs.list"));
    return unsubscribe;
  }, []);

  return {
    jobs,
    cancel: (id) => {
      window.foreman.invoke("jobs:cancel", id).catch(warn("jobs.cancel"));
    },
    markAllRead: () => {
      window.foreman
        .invoke("jobs:markRead")
        .then(setJobs, warn("jobs.markRead"));
    },
  };
}
