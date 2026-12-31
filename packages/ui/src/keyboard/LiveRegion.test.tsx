import type { NormalizedPR, RunInfo, TriageRow } from "@foreman-app/core";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { TriageData } from "../triage";
import { LiveRegion } from "./LiveRegion";

const now = new Date("2026-12-13T16:48:00Z");

const pr = (number: number, change: Partial<NormalizedPR> = {}) =>
  ({
    group: "quiet",
    reason: "waitingOnChecks",
    pr: { id: `pr-${number}`, title: `Change ${number}`, ...change },
  }) as TriageRow;
const readyToMerge = (row: TriageRow) =>
  ({ ...row, group: "attention", reason: "readyToMerge" }) as TriageRow;

const list = (minute: number, rows: TriageRow[]) =>
  ({
    state: "ready",
    updatedAt: `2026-12-13T16:${minute}:00Z`,
    view: { groups: [{ rows }], stats: { all: rows.length } },
  }) as unknown as TriageData;

/** What the region says after it has been given each of `updates` in turn. */
function said(...updates: TriageData[]) {
  const [first, ...rest] = updates.map((data) => (
    <LiveRegion data={data} now={now} />
  ));
  const { rerender } = render(first);
  for (const update of rest) rerender(update);
  return screen.getByRole("status").textContent;
}

describe("LiveRegion", () => {
  it("announces each refresh, also when the words are the same", () => {
    const first = list(40, [pr(1), pr(2)]);
    const { rerender } = render(<LiveRegion data={first} now={now} />);
    const region = screen.getByRole("status");
    expect(region.textContent).toBe("");

    rerender(<LiveRegion data={list(41, [pr(1), pr(2)])} now={now} />);
    const before = region.firstChild;
    expect(region.textContent).toBe("List updated. 2 open pull requests.");

    rerender(<LiveRegion data={list(42, [pr(1), pr(2)])} now={now} />);
    expect(region.textContent).toBe("List updated. 2 open pull requests.");
    // Screen readers speak a new node, not one that kept its text.
    expect(region.firstChild).not.toBe(before);
  });

  it("stays quiet when only the filters changed", () => {
    const { rerender } = render(
      <LiveRegion data={list(40, [pr(1), pr(2)])} now={now} />,
    );
    rerender(<LiveRegion data={list(40, [pr(1)])} now={now} />);

    expect(screen.getByRole("status").textContent).toBe("");
  });

  it("names the PRs whose status or run changed", () => {
    const run: RunInfo = {
      id: "run",
      where: "local",
      state: "queued",
      position: 1,
    };
    const running: RunInfo = {
      id: "run",
      where: "local",
      state: "running",
      startedAt: "2026-12-13T16:42:00Z",
    };

    expect(
      said(
        list(40, [pr(1), pr(2, { latestRun: run }), pr(3)]),
        list(40, [
          readyToMerge(pr(1)),
          pr(2, { latestRun: running }),
          pr(3),
          pr(4),
        ]),
      ),
    ).toBe("Change 1: Ready. Change 2: Building 6m.");
  });

  it("gives only the number when many PRs change at once", () => {
    const rows = [pr(1), pr(2), pr(3), pr(4)];

    expect(said(list(40, rows), list(41, rows.map(readyToMerge)))).toBe(
      "List updated. 4 open pull requests. 4 pull requests changed.",
    );
  });

  it("announces when GitHub stops answering", () => {
    const limited = {
      ...list(40, [pr(1)]),
      state: "rateLimited",
      retryAt: "2026-12-13T16:50:00Z",
    } as TriageData;

    expect(said(list(40, [pr(1)]), limited)).toBe(
      "GitHub is limiting requests.",
    );
  });
});
