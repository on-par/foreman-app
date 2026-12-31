import type { CiProvider, NormalizedPR, WorkflowRun } from "@foreman-app/core";
import { type ChecksData, ChecksPanel, type RerunState } from "@foreman-app/ui";
import { useState } from "react";
import { errorCode, log } from "../../shared/log";
import { useLoad } from "./useLoad";

/** The checks panel over a CI adapter. */
export function ChecksDialog({
  pr,
  ci,
  onClose,
}: {
  pr: NormalizedPR;
  ci: CiProvider;
  onClose: () => void;
}) {
  const [data, setData] = useState<ChecksData>({ state: "loading" });
  const [rerun, setRerun] = useState<RerunState>();

  const load = useLoad(
    "checks.load",
    `${pr.id} ${pr.headSha}`,
    async (): Promise<ChecksData> => {
      try {
        const [checks, runs] = await Promise.all([
          ci.listChecks(pr),
          ci.listRuns(pr),
        ]);
        return { state: "ready", checks, runs };
      } catch (error) {
        log("warn", "checks.load", errorCode(error));
        return { state: "failed" };
      }
    },
    (next) => {
      setData(next);
      setRerun(undefined);
    },
  );
  const start = async (runs: readonly WorkflowRun[]) => {
    setRerun({ status: "pending" });
    try {
      const results = await Promise.all(
        runs.map(async ({ id }) => ci.rerun?.({ repo: pr.repo, runId: id })),
      );
      const failed = results.find((result) => result?.ok === false);
      setRerun(
        failed?.ok === false
          ? { status: "failed", failure: failed.failure }
          : { status: "done" },
      );
    } catch (error) {
      log("warn", "checks.rerun", errorCode(error));
      setRerun({ status: "failed", failure: { code: "failed" } });
    }
  };

  return (
    <ChecksPanel
      pr={pr}
      data={data}
      onClose={onClose}
      onRetry={() => {
        setData({ state: "loading" });
        load();
      }}
      onRerun={ci.rerun && ((runs) => void start(runs))}
      rerun={rerun}
    />
  );
}
