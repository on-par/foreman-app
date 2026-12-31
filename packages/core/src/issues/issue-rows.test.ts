import { describe, expect, it } from "vitest";
import { fixtureIssues } from "./fixtures";
import { issueRows } from "./issue-rows";

const numbers = (search: string) =>
  issueRows(fixtureIssues, search).map(({ issue }) => issue.number);

describe("issueRows", () => {
  it.each([
    ["title", "fiscal year", [228]],
    ["label", "imports", [239]],
    ["assignee", "mrivera", [241]],
  ])("filters by %s", (_field, search, expected) => {
    expect(numbers(search)).toEqual(expected);
  });

  it("ignores case and outer spaces", () => {
    expect(numbers("  CSV Import ")).toEqual([239]);
  });

  it("keeps every issue, in order, without a search", () => {
    expect(numbers(" ")).toEqual(fixtureIssues.map(({ number }) => number));
  });

  it("lists nothing when nothing matches", () => {
    expect(numbers("no such issue")).toEqual([]);
  });

  it("gives each row the status of its own run", () => {
    const kinds = issueRows(fixtureIssues, "bug").map(({ issue, status }) => [
      issue.number,
      status.kind,
    ]);

    expect(kinds).toEqual([
      [239, "active"],
      [233, "failed"],
    ]);
  });
});
