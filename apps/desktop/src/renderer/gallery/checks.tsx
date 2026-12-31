import {
  type ActionResult,
  buildTriage,
  fixtureNow,
  fixturePRs,
  fixtureUiState,
  fixtureViewer,
} from "@foreman-app/core";
import { baseMenuItems, RowMenu } from "@foreman-app/ui";
import { SegmentedControl, Stack } from "@primer/react";
import { useState } from "react";
// The integration step exports both from their barrels and moves these imports.
/* eslint-disable import-x/no-relative-packages */
import {
  fixtureCheckRuns,
  fixtureWorkflowRuns,
} from "../../../../../packages/core/src/ci";
import * as ui from "../../../../../packages/ui/src/checks";
/* eslint-enable import-x/no-relative-packages */

const ready: ui.ChecksData = {
  state: "ready",
  checks: fixtureCheckRuns,
  runs: fixtureWorkflowRuns,
};
const scenarios: Record<
  string,
  { data: ui.ChecksData; result?: ActionResult }
> = {
  "Re-run works": { data: ready, result: { ok: true } },
  "Re-run is refused": {
    data: ready,
    result: {
      ok: false,
      failure: { code: "refused", reason: "This run is too old to re-run." },
    },
  },
  "No re-run": { data: ready },
  "No checks": { data: { state: "ready", checks: [], runs: [] } },
  Loading: { data: { state: "loading" } },
  "Load failed": { data: { state: "failed" } },
};

const ignore = () => {};
const row = buildTriage(fixturePRs, fixtureViewer, fixtureUiState, fixtureNow)
  .groups.flatMap(({ rows }) => rows)
  .find(({ pr }) => pr.requiredChecks === "failing");

/** The checks panel on fixtures, with a fake host that answers after 1 second. */
export function ChecksPage() {
  const [name, setName] = useState("Re-run works");
  const [isOpen, setIsOpen] = useState(false);
  const [rerun, setRerun] = useState<ui.RerunState>();
  const scenario = scenarios[name];
  if (!row || !scenario) return null;
  const { data, result } = scenario;

  const start = (outcome: ActionResult) => {
    setRerun({ status: "pending" });
    setTimeout(
      () =>
        setRerun(
          outcome.ok
            ? { status: "done" }
            : { status: "failed", failure: outcome.failure },
        ),
      1000,
    );
  };

  return (
    <Stack padding="normal" align="start">
      <SegmentedControl
        aria-label="Scenario"
        onChange={(index) => {
          setName(Object.keys(scenarios)[index] ?? name);
          setRerun(undefined);
        }}
      >
        {Object.keys(scenarios).map((key) => (
          <SegmentedControl.Button key={key} selected={key === name}>
            {key}
          </SegmentedControl.Button>
        ))}
      </SegmentedControl>
      <RowMenu
        title={row.pr.title}
        items={ui.checksMenuItems(
          baseMenuItems(row, {
            onCopyLink: ignore,
            onToggleFavorite: ignore,
            onMute: ignore,
            onHideRepo: ignore,
          }),
          row,
          { canRerun: result !== undefined, onOpen: () => setIsOpen(true) },
        )}
      />
      {isOpen && (
        <ui.ChecksPanel
          pr={row.pr}
          data={data}
          onClose={() => setIsOpen(false)}
          onRetry={ignore}
          onRerun={result && (() => start(result))}
          rerun={rerun}
        />
      )}
    </Stack>
  );
}
