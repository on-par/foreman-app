import type {
  ActionRequest,
  ActionResult,
  CiProvider,
  ConfirmationSummary,
  HarnessId,
  IssueDetail,
  JobRequest,
  ProfileId,
  ProfileSummary,
  TrackerProvider,
} from "@foreman-app/core";
import { useMemo } from "react";
import { errorCode, log } from "../../shared/log";
import type { TriageScreenProps } from "../screens/TriageScreen";

export interface ActionsData {
  act: TriageScreenProps["act"];
  implement: (issue: IssueDetail, notes: string) => Promise<ActionResult>;
  /** Null hides the button. */
  rerun: NonNullable<CiProvider["rerun"]> | null;
  comment: TrackerProvider["comment"];
}

const { foreman } = window;

const failed: ActionResult = { ok: false, failure: { code: "failed" } };

/**
 * The actions whose screen shows what will happen before the user presses the
 * button: the merge and approve dialogs, and the comment box.
 */
const confirmedOnScreen: readonly ActionRequest["action"][] = [
  "merge",
  "approve",
  "comment",
];

/** Whether the main process is about to do exactly what the user agreed to. */
function isWhatTheUserSaw(
  request: ActionRequest,
  { action, target, headSha, body }: ConfirmationSummary,
): boolean {
  const seen =
    "pr" in request
      ? request.pr
      : "target" in request
        ? request.target
        : undefined;
  return (
    confirmedOnScreen.includes(request.action) &&
    action === request.action &&
    target?.number === seen?.number &&
    target?.repo.owner === seen?.repo.owner &&
    target?.repo.name === seen?.repo.name &&
    headSha === ("pr" in request ? request.pr.headSha : null) &&
    body === ("body" in request ? request.body : null)
  );
}

/** Every write goes this way. The main process decides what must be confirmed. */
async function perform(request: ActionRequest): Promise<ActionResult> {
  const answer = await foreman.invoke("actions:request", request);
  if (answer.status === "done") return answer.result;
  const { confirmationId, summary } = answer;
  if (isWhatTheUserSaw(request, summary))
    return foreman.invoke("actions:confirm", confirmationId);
  log("warn", `action.${request.action}`, "NOT_CONFIRMED");
  foreman.invoke("actions:cancel", confirmationId).catch((error: unknown) => {
    log("warn", "actions.cancel", errorCode(error));
  });
  return failed;
}

function createActions(
  profileId: ProfileId,
  harness: HarnessId | null,
): ActionsData {
  const startJob = (
    job: (base: Pick<JobRequest, "profileId" | "harness">) => JobRequest,
  ): Promise<ActionResult> => {
    if (harness !== null)
      return perform({ action: "startJob", job: job({ profileId, harness }) });
    log("warn", "action.startJob", "NO_HARNESS");
    return Promise.resolve({
      ok: false,
      failure: {
        code: "refused",
        reason:
          "Foreman has not found a coding agent. Install Claude Code, or try again in a moment.",
      },
    });
  };

  return {
    act: ({ action, pr: { repo, number }, headSha, job: type = "fix" }) => {
      const pr = { repo, number, headSha };
      switch (action) {
        case "quickUpdate":
          return perform({ profileId, action: "updateBranch", pr });
        case "markReady":
        case "approve":
        case "merge":
          return perform({ profileId, action, pr });
        case "fix":
          return startJob((base) => ({ ...base, type: "fix", target: pr }));
        case "sendAgent":
          return startJob((base) =>
            type === "implement"
              ? { ...base, type, target: { repo, number } }
              : { ...base, type, target: pr },
          );
      }
    },
    implement: ({ repo, number }, notes) =>
      startJob((base) => ({
        ...base,
        type: "implement",
        target: { repo, number },
        ...(notes.trim() && { notes: notes.trim() }),
      })),
    rerun: ({ repo, runId }) =>
      perform({ profileId, action: "rerunChecks", run: { repo, runId } }),
    comment: async ({ repo, number }, body) => {
      const result = await perform({
        profileId,
        action: "comment",
        target: { repo, number },
        body: body.trim(),
      });
      // The port promises a rejection, which the screen shows as a failure.
      if (!result.ok)
        throw Object.assign(new Error("Comment failed"), {
          code: result.failure.code,
        });
    },
  };
}

const unavailable: ActionsData = {
  act: () => Promise.resolve(failed),
  implement: () => Promise.resolve(failed),
  rerun: null,
  comment: () => Promise.reject(new Error("No profile")),
};

/** Everything the user can do, for one profile and the harness that new jobs use. */
export function useActions(
  profile: ProfileSummary | null,
  harness: HarnessId | null,
): ActionsData {
  const id = profile?.id;
  return useMemo(
    () => (id === undefined ? unavailable : createActions(id, harness)),
    [id, harness],
  );
}
