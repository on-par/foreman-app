import {
  type ActionFailure,
  type ActionResult,
  type IssueRef,
  type Log,
  mergeFailure,
  type NormalizedPR,
  type Outcome,
  type Profile,
  ProviderError,
  providerOutcome,
  type PrRef,
  pullRequestFailure,
  type RunInfo,
} from "@foreman-app/core";
import { loadChecks } from "../ci/provider";
import { createGraphql, parseJson } from "../gh/graphql";
import type { GhRunner } from "../gh/runner";
import { type GitHubPull, normalizePull } from "../pulls/normalise";
import { createGitHost } from "../pulls/provider";
import { detailsRequest, pullAlias } from "../pulls/query";
import { commandFor, type GitHubActionRequest, viewArgs } from "./args";
import { fromGh, fromProvider } from "./failure";

export type { GitHubActionRequest } from "./args";

/** The PR or issue an action is about, as GitHub has it now. */
export interface ActionTarget {
  /** Null for a workflow run. */
  title: string | null;
}

export interface GitHubActions {
  /**
   * Reads the target again, and says why the action must not run. Changes
   * nothing. `latestRun` is the PR's agent run, which GitHub does not know.
   */
  check(
    request: GitHubActionRequest,
    latestRun?: RunInfo | null,
  ): Promise<Outcome<ActionTarget, ActionFailure>>;
  /** Checks, and then writes to GitHub once. It never tries again. */
  perform(
    request: GitHubActionRequest,
    latestRun?: RunInfo | null,
  ): Promise<ActionResult>;
}

interface PullView {
  id: string;
  title: string;
  state: string;
  headRefOid: string;
}

/** Writes to GitHub with one profile's login (ADR 0007, 0008). */
export function createGitHubActions(
  runner: GhRunner,
  profile: Pick<Profile, "hostAccount">,
  log: Log,
): GitHubActions {
  const graphql = createGraphql(runner, profile, log);
  const host = createGitHost(runner, profile, log);

  const view = async <T>(
    kind: "pr" | "issue",
    target: IssueRef,
    fields: readonly (keyof T & string)[],
  ): Promise<T> => {
    const id = `gh.${kind}.view`;
    const args = viewArgs(kind, target, fields);
    const result = await runner.run({ id, args });
    if (!result.ok) throw new ProviderError(result.failure);
    return parseJson(result.stdout, id, log) as T;
  };

  /** One PR in the same shape as the list, with every check. */
  const readPull = async (id: string, pr: PrRef): Promise<NormalizedPR> => {
    const [answer, checks] = await Promise.all([
      graphql<Partial<Record<string, GitHubPull | null>>>(detailsRequest([id])),
      loadChecks(graphql, pr, log),
    ]);
    const pull = answer.data[pullAlias(0)];
    return pull?.id ? normalizePull(pull, checks, false) : answer.fail();
  };

  const checkPull = async (
    { action, pr }: Extract<GitHubActionRequest, { pr: PrRef }>,
    latestRun: RunInfo | null,
  ): Promise<Outcome<ActionTarget, ActionFailure>> => {
    const [viewer, found] = await Promise.all([
      host.viewer(),
      view<PullView>("pr", pr, ["id", "title", "state", "headRefOid"]),
    ]);
    const { title } = found;
    const isOpen = found.state === "OPEN";
    let failure = pullRequestFailure(pr, { headSha: found.headRefOid, isOpen });
    if (!failure && action === "merge") {
      const pull = { ...(await readPull(found.id, pr)), latestRun };
      failure =
        pullRequestFailure(pr, { headSha: pull.headSha, isOpen }) ??
        mergeFailure(pull, viewer, new Date());
    }
    if (!failure) return { ok: true, value: { title } };
    log("warn", `action.${action}`, failure.code);
    return { ok: false, failure };
  };

  const check: GitHubActions["check"] = async (request, latestRun = null) => {
    const id = `action.${request.action}`;
    // `gh` answers with any login it finds, so an unnamed one proves nothing.
    if (!profile.hostAccount.login) {
      log("warn", id, "UNKNOWN_ACCOUNT");
      return { ok: false, failure: { code: "notPermitted" } };
    }
    const read = async (): Promise<Outcome<ActionTarget, ActionFailure>> => {
      if ("pr" in request) return checkPull(request, latestRun);
      // `viewer` rejects when the login is another account's.
      if ("run" in request) {
        await host.viewer();
        return { ok: true, value: { title: null } };
      }
      const kind =
        request.action === "close" && request.targetKind === "pullRequest"
          ? "pr"
          : "issue";
      const [{ title }] = await Promise.all([
        view<ActionTarget>(kind, request.target, ["title"]),
        host.viewer(),
      ]);
      return { ok: true, value: { title } };
    };
    const outcome = await providerOutcome(read(), log, id);
    return outcome.ok
      ? outcome.value
      : { ok: false, failure: fromProvider(outcome.failure) };
  };

  return {
    check,
    perform: async (request, latestRun) => {
      const checked = await check(request, latestRun);
      if (!checked.ok) return checked;
      const result = await runner.run({
        id: `action.${request.action}`,
        ...commandFor(request),
      });
      return result.ok ? { ok: true } : { ok: false, failure: fromGh(result) };
    },
  };
}
