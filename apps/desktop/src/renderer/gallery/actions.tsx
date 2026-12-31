import {
  buildTriage,
  type Capabilities,
  fixtureNow,
  fixturePRs,
  fixtureUiState,
  fixtureViewer,
  type NormalizedPR,
  type TriageRow,
} from "@foreman-app/core";
import {
  baseMenuItems,
  TriageView,
  type TriageViewProps,
} from "@foreman-app/ui";
import { SegmentedControl, Stack } from "@primer/react";
import { useReducer, useRef, useState } from "react";
// The integration step exports both from their barrels and moves these imports.
/* eslint-disable import-x/no-relative-packages */
import * as core from "../../../../../packages/core/src/actions";
import * as ui from "../../../../../packages/ui/src/actions";
/* eslint-enable import-x/no-relative-packages */

const product = "Foreman";
const lockStates: Capabilities["cloudRuns"][] = ["on", "locked", "absent"];
const outcomes = ["succeed", "are refused", "find a new commit"] as const;
type Outcome = (typeof outcomes)[number];

const results: Record<Outcome, core.ActionResult> = {
  succeed: { ok: true },
  "are refused": {
    ok: false,
    failure: { code: "refused", reason: "A required review is missing." },
  },
  "find a new commit": { ok: false, failure: { code: "headMoved" } },
};

const ignore = () => {};
const filters: Omit<TriageViewProps, "data" | "menuItems" | "renderActions"> = {
  now: fixtureNow,
  org: "tallgrass",
  product,
  filters: fixtureUiState,
  onFiltersChange: ignore,
  onStatClick: ignore,
  onClearFilters: ignore,
  onRefresh: ignore,
  collapsedGroups: [],
  onToggleGroup: ignore,
  onShowMore: ignore,
  selectedIds: [],
  onSelectionChange: ignore,
  onToggleFavorite: ignore,
};

/** Every row action on fixtures, with a fake host that answers after 1 second. */
export function ActionsPage() {
  const [cloudRuns, setCloudRuns] =
    useState<Capabilities["cloudRuns"]>("locked");
  const [outcome, setOutcome] = useState<Outcome>("succeed");
  const [prs, setPrs] = useState(fixturePRs);
  const [state, dispatch] = useReducer(core.actionState, {});
  const [overlay, setOverlay] = useState<{
    prId: string;
    kind: ui.RowOverlay;
  } | null>(null);
  const [confirming, setConfirming] = useState<{
    prId: string;
    action: "merge" | "approve";
  } | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const isNarrow = ui.useIsNarrow(listRef);

  const capabilities: Capabilities = { cloudRuns, agentChat: "off" };
  const view = buildTriage(prs, fixtureViewer, fixtureUiState, fixtureNow);
  const confirmingPr = prs.find(({ id }) => id === confirming?.prId);

  const start = (action: core.TrackedAction, { id: prId }: NormalizedPR) => {
    dispatch({ type: "started", prId, action });
    setTimeout(() => {
      const result = results[outcome];
      dispatch({ type: "finished", prId, result });
      if (result.ok) setConfirming(null);
    }, 1000);
  };
  const tracked =
    (action: core.TrackedAction) =>
    ({ pr }: TriageRow) =>
      start(action, pr);
  const confirm =
    (action: "merge" | "approve") =>
    ({ pr }: TriageRow) =>
      setConfirming({ prId: pr.id, action });
  const open =
    (kind: ui.RowOverlay) =>
    ({ pr }: TriageRow) =>
      setOverlay({ prId: pr.id, kind });

  const confirmProps = confirmingPr && {
    pr: confirmingPr,
    entry: state[confirmingPr.id],
    onCancel: () => {
      dispatch({ type: "dismissed", prId: confirmingPr.id });
      setConfirming(null);
    },
    onRefresh: () => {
      setPrs(
        prs.map((pr) =>
          pr === confirmingPr ? { ...pr, headSha: `next-${pr.headSha}` } : pr,
        ),
      );
      dispatch({ type: "dismissed", prId: confirmingPr.id });
    },
  };

  return (
    <Stack padding="normal">
      <Stack direction="horizontal">
        <SegmentedControl
          aria-label="Cloud runs"
          onChange={(index) => setCloudRuns(lockStates[index] ?? "locked")}
        >
          {lockStates.map((name) => (
            <SegmentedControl.Button key={name} selected={name === cloudRuns}>
              {`Cloud ${name}`}
            </SegmentedControl.Button>
          ))}
        </SegmentedControl>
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
      </Stack>

      <ui.CloudLockedStrip
        capabilities={capabilities}
        product={product}
        onConnect={ignore}
      />
      <div ref={listRef}>
        <TriageView
          {...filters}
          data={{
            state: "ready",
            view: { ...view, groups: core.applyActions(view.groups, state) },
            updatedAt: fixtureNow.toISOString(),
          }}
          onRefresh={() => dispatch({ type: "refreshed" })}
          menuItems={(row) =>
            ui.actionMenuItems(
              baseMenuItems(row, {
                onCopyLink: ignore,
                onToggleFavorite: ignore,
                onMute: ignore,
                onHideRepo: ignore,
              }),
              core.menuItems(row, capabilities, {
                isNarrow,
                entry: state[row.pr.id],
              }),
              row,
              {
                sendAgent: open("jobs"),
                viewRun: ignore,
                quickUpdate: tracked("quickUpdate"),
                merge: confirm("merge"),
                fixInCloud: open("lockedHint"),
              },
            )
          }
          renderActions={(row) => (
            <ui.RowActions
              row={row}
              primary={core.primaryAction(row, capabilities)}
              secondary={core.secondaryAction(row, capabilities)}
              // The open dialog shows the result itself.
              entry={
                confirming?.prId === row.pr.id ? undefined : state[row.pr.id]
              }
              handlers={{
                fix: tracked("fix"),
                viewRun: ignore,
                quickUpdate: tracked("quickUpdate"),
                markReady: tracked("markReady"),
                merge: confirm("merge"),
                review: ignore,
                security: ignore,
                approve: confirm("approve"),
                sendAgent: tracked("sendAgent"),
              }}
              isNarrow={isNarrow}
              overlay={overlay?.prId === row.pr.id ? overlay.kind : null}
              onOverlayChange={(kind) =>
                setOverlay(kind && { prId: row.pr.id, kind })
              }
              onDismissFailure={() =>
                dispatch({ type: "dismissed", prId: row.pr.id })
              }
              product={product}
              onConnect={ignore}
            />
          )}
        />
      </div>

      {confirmProps && confirming?.action === "merge" && (
        <ui.MergeConfirmDialog
          {...confirmProps}
          readiness={core.mergeReadiness(confirmProps.pr)}
          onMerge={() => start("merge", confirmProps.pr)}
        />
      )}
      {confirmProps && confirming?.action === "approve" && (
        <ui.ApproveConfirmDialog
          {...confirmProps}
          onConfirm={() => start("approve", confirmProps.pr)}
        />
      )}
    </Stack>
  );
}
