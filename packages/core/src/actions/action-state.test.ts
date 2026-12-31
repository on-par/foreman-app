import { describe, expect, it } from "vitest";
import {
  buildTriage,
  defaultTriageUiState,
  fixtureNow,
  fixtureViewer,
} from "../triage";
import { makePR } from "../triage/fixtures";
import {
  type ActionEvent,
  type ActionResult,
  type ActionState,
  actionState,
  applyActions,
  type TrackedAction,
} from "./action-state";

const after = (...events: ActionEvent[]) =>
  events.reduce<ActionState>(actionState, {});
const start = (prId: string, action: TrackedAction): ActionEvent => ({
  type: "started",
  prId,
  action,
});
const finish = (prId: string, result: ActionResult): ActionEvent => ({
  type: "finished",
  prId,
  result,
});
const refusal: ActionResult = {
  ok: false,
  failure: { code: "refused", reason: "Reviews are missing." },
};

const mine = { login: fixtureViewer.login, isBot: false };
const behind = makePR({
  number: 1,
  author: mine,
  mergeState: "behind",
  behindBy: 2,
});
const draft = makePR({ number: 2, author: mine, isDraft: true });
const other = makePR({ number: 3, author: mine });
const { groups } = buildTriage(
  [behind, draft, other],
  fixtureViewer,
  defaultTriageUiState,
  fixtureNow,
);
const shown = (state: ActionState) =>
  applyActions(groups, state).flatMap(({ visibleRows }) =>
    visibleRows.map(({ pr }) => pr),
  );

describe("actionState", () => {
  it("follows an action from start to success", () => {
    const pending = after(start("a", "merge"));
    expect(pending).toEqual({ a: { action: "merge", status: "pending" } });

    expect(actionState(pending, finish("a", { ok: true }))).toEqual({
      a: { action: "merge", status: "done" },
    });
  });

  it("keeps the failure, with its code, until the user dismisses it", () => {
    const failed = after(
      start("a", "merge"),
      finish("a", refusal),
      start("b", "approve"),
      { type: "refreshed", asOf: {} },
    );
    expect(failed).toEqual({
      a: {
        action: "merge",
        status: "failed",
        failure: { code: "refused", reason: "Reviews are missing." },
      },
      b: { action: "approve", status: "pending" },
    });

    expect(actionState(failed, { type: "dismissed", prId: "a" })).toEqual({
      b: { action: "approve", status: "pending" },
    });
  });

  it("replaces a failure when the user tries again", () => {
    expect(
      after(start("a", "merge"), finish("a", refusal), start("a", "merge")),
    ).toEqual({ a: { action: "merge", status: "pending" } });
  });

  it("does not let a dismissal hide an action that is still running", () => {
    const pending = after(start("a", "merge"));

    expect(actionState(pending, { type: "dismissed", prId: "a" })).toEqual(
      pending,
    );
  });

  it("drops a finished action once a refresh shows its effect", () => {
    const done = after(start("a", "merge"), finish("a", { ok: true }));

    expect(actionState(done, { type: "refreshed", asOf: done })).toEqual({});
  });

  it("keeps an action that finished after the refresh was asked for", () => {
    const asOf = after(start("a", "merge"));
    const done = actionState(asOf, finish("a", { ok: true }));

    expect(actionState(done, { type: "refreshed", asOf })).toEqual(done);
  });

  it("ignores a result for an action it is not waiting for", () => {
    expect(after(finish("a", refusal))).toEqual({});
  });
});

describe("applyActions", () => {
  it("shows the outcome at once and takes it back on failure", () => {
    const pending = after(
      start(behind.id, "quickUpdate"),
      start(draft.id, "markReady"),
    );
    const byId = (state: ActionState, id: string) =>
      shown(state).find((pr) => pr.id === id);

    expect(byId(pending, behind.id)).toMatchObject({
      mergeState: "unknown",
      behindBy: null,
    });
    expect(byId(pending, draft.id)?.isDraft).toBe(false);

    const failed = [
      finish(behind.id, refusal),
      finish(draft.id, refusal),
    ].reduce(actionState, pending);
    expect(byId(failed, behind.id)).toEqual(behind);
    expect(byId(failed, draft.id)).toEqual(draft);
  });

  it("leaves every row in its place until the next refresh", () => {
    const done = after(
      start(draft.id, "markReady"),
      finish(draft.id, { ok: true }),
    );
    const ids = (state: ActionState) => shown(state).map(({ id }) => id);

    expect(ids(done)).toEqual(ids({}));
    expect(ids(done)).toHaveLength(3);
  });
});
