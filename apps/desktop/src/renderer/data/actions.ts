import type {
  ActionResult,
  CiProvider,
  HarnessId,
  IssueDetail,
  ProfileSummary,
  TrackerProvider,
} from "@foreman-app/core";
import type { TriageScreenProps } from "../screens/TriageScreen";

export interface ActionsData {
  act: TriageScreenProps["act"];
  implement: (issue: IssueDetail, notes: string) => Promise<ActionResult>;
  /** Null hides the button. */
  rerun: NonNullable<CiProvider["rerun"]> | null;
  comment: TrackerProvider["comment"];
}

const failed = (): Promise<ActionResult> =>
  Promise.resolve({ ok: false, failure: { code: "failed" } });

const stub: ActionsData = {
  act: failed,
  implement: failed,
  rerun: null,
  comment: () => Promise.reject(new Error("Not implemented")),
};

/**
 * Everything the user can do, for one profile and the harness that new jobs use.
 * Stub: every action fails.
 */
export const useActions: (
  profile: ProfileSummary | null,
  harness: HarnessId | null,
) => ActionsData = () => stub;
