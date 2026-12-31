import type { ActionResult } from "@foreman-app/core";
import { fixtureNow } from "@foreman-app/core";
import { ViewSwitch } from "@foreman-app/ui";
import { SegmentedControl, Stack } from "@primer/react";
import { useState } from "react";
// The integration step exports both from their barrels and moves these imports.
/* eslint-disable import-x/no-relative-packages */
import * as core from "../../../../../packages/core/src/issues";
import * as ui from "../../../../../packages/ui/src/issues";
/* eslint-enable import-x/no-relative-packages */

const ledgerWeb = "tallgrass/ledger-web";
const repos = [ledgerWeb, "tallgrass/ledger-api"];
const outcomes = ["succeed", "are refused"] as const;
type Outcome = (typeof outcomes)[number];

const results: Record<Outcome, ActionResult> = {
  succeed: { ok: true },
  "are refused": {
    ok: false,
    failure: { code: "refused", reason: "This issue is locked." },
  },
};

const ignore = () => {};

/** The issues screen on fixtures, with a fake host that answers after 1 second. */
export function IssuesPage() {
  const [issues, setIssues] = useState(core.fixtureIssues);
  const [repo, setRepo] = useState(ledgerWeb);
  const [search, setSearch] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<Outcome>("succeed");
  const [isLoading, setIsLoading] = useState(false);

  // The second repo has no issues, to show the empty state.
  const repoIssues = repo === ledgerWeb ? issues : [];
  const open = issues.find(({ id }) => id === openId);

  const answer = async () => {
    await new Promise((resolve) => setTimeout(resolve, 1000));
    return results[outcome];
  };
  const implement = async (number: number) => {
    const result = await answer();
    if (result.ok)
      setIssues((current) =>
        current.map((issue) =>
          issue.number === number
            ? {
                ...issue,
                latestRun: {
                  id: `run-${number}-next`,
                  where: "local",
                  state: "queued",
                  position: 2,
                  pullRequestUrl: null,
                },
              }
            : issue,
        ),
      );
    return result;
  };
  const refresh = () => {
    setIsLoading(true);
    setTimeout(() => setIsLoading(false), 1000);
  };

  return (
    <Stack padding="normal">
      <SegmentedControl
        aria-label="Result"
        onChange={(index) => setOutcome(outcomes[index] ?? "succeed")}
      >
        {outcomes.map((name) => (
          <SegmentedControl.Button key={name} selected={name === outcome}>
            {`Actions ${name}`}
          </SegmentedControl.Button>
        ))}
      </SegmentedControl>

      <ui.IssuesView
        data={
          isLoading
            ? { state: "loading" }
            : {
                state: "ready",
                rows: core.issueRows(repoIssues, search),
                openCount: repoIssues.length,
              }
        }
        now={fixtureNow}
        repo={repo}
        repos={repos}
        onRepoChange={setRepo}
        search={search}
        onSearchChange={setSearch}
        onRefresh={refresh}
        onOpen={({ id }) => setOpenId(id)}
        leading={<ViewSwitch view="issues" onChange={ignore} />}
      />
      {open && (
        <ui.IssueDetail
          issue={core.fixtureIssueDetail(open)}
          status={core.agentStatus(open.latestRun)}
          now={fixtureNow}
          harness="Codex"
          onClose={() => setOpenId(null)}
          onComment={answer}
          onAttach={ignore}
          onImplement={implement}
        />
      )}
    </Stack>
  );
}
