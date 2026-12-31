import { describe, expect, it } from "vitest";
import { listChecksArgs, listRunsArgs, rerunArgs } from "./args";

const repo = { owner: "tallgrass", name: "ledger-web" };
const pr = { repo, number: 214, headSha: "1111111aaaa" };

describe("gh arguments", () => {
  it("asks for the checks of this PR", () => {
    const args = listChecksArgs(pr);

    expect(args).toEqual(
      expect.arrayContaining([
        "owner=tallgrass",
        "name=ledger-web",
        "number=214",
      ]),
    );
  });

  it("asks for the runs of the head commit only", () => {
    expect(listRunsArgs(pr).join(" ")).toContain(
      "--repo tallgrass/ledger-web --commit 1111111aaaa",
    );
  });

  it("re-runs only the failed jobs", () => {
    expect(rerunArgs({ repo, runId: "1002" })).toEqual([
      "run",
      "rerun",
      "1002",
      "--repo",
      "tallgrass/ledger-web",
      "--failed",
    ]);
  });
});
