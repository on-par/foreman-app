import { expect, it } from "vitest";
import type { NormalizedPR } from "../model";
import { fixtureNow, fixtureUiState, fixtureViewer, makePR } from "./fixtures";
import type { TriageGroup } from "./groups";
import { holdOrder } from "./hold-order";
import { buildTriage, type TriageUiState } from "./view-model";

const groups = (
  prs: readonly NormalizedPR[],
  ui: Partial<TriageUiState> = {},
) =>
  buildTriage(prs, fixtureViewer, { ...fixtureUiState, ...ui }, fixtureNow)
    .groups;
const numbers = (list: readonly TriageGroup[]) =>
  Object.fromEntries(
    list.map(({ name, visibleRows }) => [
      name,
      visibleRows.map(({ pr }) => pr.number),
    ]),
  );

/** A PR in Needs attention. A later minute sorts higher. */
const request = (number: number, minute: number) =>
  makePR({
    number,
    reviewRequestedFromViewer: true,
    updatedAt: `2026-12-13T12:${minute}:00Z`,
  });
const a = request(1, 30);
const b = request(2, 20);
const c = request(3, 10);
const reviewed = (pr: NormalizedPR): NormalizedPR => ({
  ...pr,
  title: "Fresh title",
  reviewers: [
    {
      login: fixtureViewer.login,
      isBot: false,
      review: { verdict: "approved", commitSha: pr.headSha },
    },
  ],
});

it("keeps the pinned row in place when a more urgent PR lands above it", () => {
  const next = groups([request(9, 50), a, b, c]);
  expect(numbers(next)).toEqual({ attention: [9, 1, 2, 3] });
  expect(numbers(holdOrder(groups([a, b, c]), next, b.id))).toEqual({
    attention: [9, 2, 1, 3],
  });
});

it("shows the pinned row's fresh data and finds it by PR id", () => {
  const changed = { ...request(2, 55), title: "Fresh title" };
  const held = holdOrder(
    groups([a, b, c]),
    groups([request(9, 50), a, changed, c]),
    b.id,
  );
  expect(held[0]?.rows[1]?.pr).toEqual(changed);
});

it("keeps the pinned row visible when new rows would push it past the limit", () => {
  const rows = [31, 32, 33, 34, 35].map((minute) => request(minute, minute));
  const next = groups([...rows, request(50, 50), request(51, 51)]);
  const [held] = holdOrder(groups(rows), next, "tallgrass/ledger-web#31");
  expect(held?.visibleRows.map(({ pr }) => pr.number)).toEqual([
    51, 50, 35, 34, 31,
  ]);
  expect(held?.hiddenCount).toBe(2);
});

it("keeps the pinned row in its group when its classification changes", () => {
  const held = holdOrder(groups([a, b, c]), groups([a, reviewed(b), c]), b.id);
  expect(numbers(held)).toEqual({ attention: [1, 2, 3] });
  expect(held[0]?.rows[1]).toMatchObject({
    reason: "reviewed",
    pr: { title: "Fresh title" },
  });
});

it("keeps a group that only the pinned row still needs", () => {
  const other = makePR({ number: 8 });
  const held = holdOrder(
    groups([b, other]),
    groups([reviewed(b), other]),
    b.id,
  );
  expect(numbers(held)).toEqual({ attention: [2], quiet: [8] });
});

it("moves the pinned row up only when rows above it are gone", () => {
  expect(numbers(holdOrder(groups([a, b, c]), groups([c]), c.id))).toEqual({
    attention: [3],
  });
});

it("keeps groups expanded", () => {
  const rows = [31, 32, 33, 34, 35, 36].map((minute) =>
    request(minute, minute),
  );
  const ui: Partial<TriageUiState> = { expandedGroups: ["attention"] };
  const held = holdOrder(
    groups(rows, ui),
    groups([...rows, request(50, 50)], ui),
    "tallgrass/ledger-web#31",
  );
  expect(numbers(held)).toEqual({
    attention: [50, 36, 35, 34, 33, 31, 32],
  });
});

it.each([
  ["nothing is pinned", null],
  ["the pinned PR is gone from the new list", c.id],
  ["the pinned PR was not in the old list", "tallgrass/ledger-web#9"],
])("uses the new order when %s", (_, pinnedId) => {
  const next = groups([request(9, 50), b, a]);
  expect(holdOrder(groups([a, b, c]), next, pinnedId)).toEqual(next);
});
