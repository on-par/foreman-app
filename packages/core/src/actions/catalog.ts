import type { PrRef, RunRef } from "../ci";
import type { IssueRef } from "../issues";
import type { JobRequest } from "../jobs";
import type { ProfileId } from "../profiles";

export type ActionKind = "read" | "write";

/**
 * `always` asks the user every time, whoever the actor is. `unlessAutoApproved`
 * asks unless the user allowed the action beforehand; a click is the user's own
 * approval, so only the other actors are asked.
 */
export type Confirm = "always" | "unlessAutoApproved" | "never";

export type Actor = "click" | "chat" | "job";

/**
 * One action to perform (ADR 0005). `profileId` is the profile the user was
 * looking at, so switching meanwhile never sends it from another account.
 * A `PrRef` carries the head commit the user saw.
 */
export type ActionRequest =
  | ({ profileId: ProfileId } & (
      | {
          action: "updateBranch" | "markReady" | "approve" | "merge";
          pr: PrRef;
        }
      | { action: "requestReview"; pr: PrRef; reviewers: readonly string[] }
      | { action: "comment"; target: IssueRef; body: string }
      | {
          action: "close";
          target: IssueRef;
          targetKind: "pullRequest" | "issue";
        }
      | { action: "rerunChecks"; run: RunRef }
    ))
  /** The job names its own profile, and stays pinned to it. */
  | { action: "startJob"; job: JobRequest }
  | {
      action: "startCloudRun" | "addToCloudQueue" | "removeFromCloudQueue";
      issue: IssueRef;
    }
  | { action: "stopCloudRun"; runId: string };

export type WriteActionId = ActionRequest["action"];
export type ReadActionId =
  "listPullRequests" | "listChecks" | "listIssues" | "listJobs";
export type ActionId = ReadActionId | WriteActionId;

export interface ActionRule {
  kind: ActionKind;
  confirm: Confirm;
  actors: readonly Actor[];
}

const read: ActionRule = {
  kind: "read",
  confirm: "never",
  actors: ["click", "chat", "job"],
};
/** A job never writes through the catalog: it only pushes its own work. */
const write: ActionRule = {
  kind: "write",
  confirm: "unlessAutoApproved",
  actors: ["click", "chat"],
};
const confirmedWrite: ActionRule = { ...write, confirm: "always" };

/** Every action, with the rules the action service enforces (ADR 0005, 0016). */
export const actionCatalog: Readonly<Record<ActionId, ActionRule>> = {
  listPullRequests: read,
  listChecks: read,
  listIssues: read,
  listJobs: read,
  updateBranch: write,
  markReady: write,
  requestReview: write,
  rerunChecks: write,
  startJob: write,
  stopCloudRun: write,
  addToCloudQueue: write,
  approve: confirmedWrite,
  comment: confirmedWrite,
  close: confirmedWrite,
  merge: confirmedWrite,
  startCloudRun: confirmedWrite,
  removeFromCloudQueue: confirmedWrite,
};

/** What the user is asked to confirm, as the main process sees it. */
export interface ConfirmationSummary {
  action: WriteActionId;
  target: IssueRef | null;
  /** The title of the PR or issue. */
  title: string | null;
  /** The commit the confirmation is bound to. */
  headSha: string | null;
  /** The exact text that will be posted. */
  body: string | null;
}
