import type {
  ActionRequest,
  ActionResult,
  Actor,
  Profile,
  WriteActionId,
} from "@foreman-app/core";

/** The request of one action, such as `RequestFor<"startJob">`. */
export type RequestFor<A extends WriteActionId> = ActionRequest & { action: A };

export interface ActionContext {
  /** Who asked for it. */
  actor: Actor;
  /** The profile the request names. Null only for the cloud actions, which name none. */
  profile: Profile | null;
}

/**
 * Performs one action, at most once per call. The action service has already
 * checked the actor and the confirmation, and that the profile exists. An
 * expected failure is a value. A throw means a bug.
 */
export interface Executor<A extends WriteActionId = WriteActionId> {
  (request: RequestFor<A>, context: ActionContext): Promise<ActionResult>;
  /**
   * The title of the PR or issue, for the `ConfirmationSummary`. Add it with
   * `Object.assign(execute, { title })`. Left out, the summary has no title.
   */
  title?: (
    request: RequestFor<A>,
    context: ActionContext,
  ) => Promise<string | null>;
}

/** What an area returns as `executors`, such as `Executors<"startJob">`. */
export type Executors<A extends WriteActionId = WriteActionId> = {
  readonly [K in A]?: Executor<K>;
};
