import {
  type ActionResult,
  actionState,
  applyActions,
  buildTriage,
  type Capabilities,
  type CiProvider,
  type GroupName,
  holdOrder,
  type JobType,
  menuItems,
  mergeReadiness,
  type NormalizedPR,
  primaryAction,
  secondaryAction,
  type TrackedAction,
  type TriageGroup,
  type TriageRow,
  type TriageUiState,
  toggleStat,
  type Viewer,
} from "@foreman-app/core";
import {
  ApproveConfirmDialog,
  actionMenuItems,
  baseMenuItems,
  CloudLockedStrip,
  checksMenuItems,
  LiveRegion,
  MergeConfirmDialog,
  RowActions,
  type RowOverlay,
  ShortcutDialog,
  type TriageData,
  TriageView,
  type TriageViewProps,
  useIsNarrow,
  useTriageKeyboard,
} from "@foreman-app/ui";
import { useLayoutEffect, useReducer, useRef, useState } from "react";
import { errorCode, log } from "../../shared/log";
import { ChecksDialog } from "./ChecksDialog";
import { useLoad } from "./useLoad";

interface LoadedList {
  prs: readonly NormalizedPR[];
  /** ISO 8601. */
  updatedAt: string;
}

/** What one refresh brings. The screen keeps the last list by itself. */
export type TriageResult =
  | ({ state: "ready" } & LoadedList)
  | { state: "rateLimited"; retryAt: string }
  | { state: "disconnected" };

export interface ActionRequest {
  action: TrackedAction;
  pr: NormalizedPR;
  /** The commit the user saw. */
  headSha: string;
  /** Which job Send agent starts. */
  job?: JobType;
}

export interface TriageScreenProps
  extends Pick<
    TriageViewProps,
    | "now"
    | "org"
    | "product"
    | "leading"
    | "roleNotes"
    | "onNewIssue"
    | "draftReviews"
    | "autoUpdate"
    | "onAccessClick"
    | "onNeedsUpdatingClick"
  > {
  viewer: Viewer;
  capabilities: Capabilities;
  /** The host keeps this, so it outlives the screen. */
  ui: TriageUiState;
  onUiChange: (change: Partial<TriageUiState>) => void;
  load: () => Promise<TriageResult>;
  act: (request: ActionRequest) => Promise<ActionResult>;
  ci: CiProvider;
  onCopy: (text: string) => void;
  onHideRepo?: (repo: NormalizedPR["repo"]) => void;
  onViewRun: (row: TriageRow) => void;
  onReconnect: () => void;
  onSecurity?: (row: TriageRow) => void;
  onConnect?: () => void;
  onToggleNav: () => void;
  onToggleChat: () => void;
}

type OpenDialog = { kind: "merge" | "approve" | "checks"; prId: string };

const toggle = <T,>(list: readonly T[], item: T) =>
  list.includes(item)
    ? list.filter((other) => other !== item)
    : [...list, item];

/** The pull request triage screen: core's logic, the keyboard and the view. */
export function TriageScreen({
  viewer,
  capabilities,
  ui,
  onUiChange,
  load,
  act,
  ci,
  onCopy,
  onHideRepo,
  onViewRun,
  onReconnect,
  onSecurity,
  onConnect,
  onToggleNav,
  onToggleChat,
  ...viewProps
}: TriageScreenProps) {
  const { now, product } = viewProps;
  const [list, setList] = useState<LoadedList | null>(null);
  const [problem, setProblem] = useState<
    Exclude<TriageResult, { state: "ready" }> | { state: "failed" } | null
  >(null);
  /** The row that must not move, and the groups it was in when that began. */
  const [pin, setPin] = useState<{
    id: string | null;
    groups: readonly TriageGroup[];
  }>({ id: null, groups: [] });
  const [actions, dispatch] = useReducer(actionState, {});
  const [collapsedGroups, setCollapsedGroups] = useState<GroupName[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [overlay, setOverlay] = useState<{
    prId: string;
    kind: RowOverlay;
  } | null>(null);
  const [dialog, setDialog] = useState<OpenDialog | null>(null);
  const [showsShortcuts, setShowsShortcuts] = useState(false);

  const built = list && buildTriage(list.prs, viewer, ui, now);
  const groups = built ? holdOrder(pin.groups, built.groups, pin.id) : [];
  const shownGroups = useRef(groups);
  useLayoutEffect(() => {
    shownGroups.current = groups;
  });

  const loadList = async () => {
    const asOf = actions;
    try {
      return { result: await load(), asOf };
    } catch (error) {
      log("warn", "triage.load", errorCode(error));
      return { result: { state: "failed" } as const, asOf };
    }
  };
  const refresh = useLoad("triage.load", "", loadList, ({ result, asOf }) => {
    // A list that is already on screen stays there.
    if (result.state === "failed" && list) return;
    if (result.state !== "ready") {
      setProblem(result);
      return;
    }
    setPin({ id: keyboard.pinnedId(), groups: shownGroups.current });
    setList(result);
    setProblem(null);
    dispatch({ type: "refreshed", asOf });
  });

  /** A new filter or order is the user's own move, so it ends the pin. */
  const changeFilters = (change: Partial<TriageUiState>) => {
    setPin({ id: null, groups: [] });
    onUiChange(change);
  };

  const data = ((): TriageData => {
    if (problem?.state === "disconnected")
      return {
        state: "disconnected",
        onReconnect: () => {
          onReconnect();
          refresh();
        },
      };
    // Also a rate limit, whose own banner needs a list under it.
    if (problem?.state === "failed" || (problem && !list))
      return {
        state: "failed",
        onRetry: () => {
          setProblem(null);
          refresh();
        },
      };
    if (!list || !built) return { state: "loading" };
    const view = { ...built, groups: applyActions(groups, actions) };
    return {
      ...(problem ?? { state: "ready" }),
      view,
      updatedAt: list.updatedAt,
    };
  })();

  const keyboard = useTriageKeyboard({
    data,
    collapsedGroups,
    filters: ui,
    onFiltersChange: changeFilters,
    onRefresh: refresh,
    onShowShortcuts: () => setShowsShortcuts(true),
    onToggleNav,
    onToggleChat,
  });
  const isNarrow = useIsNarrow(keyboard.ref);

  const start = async (
    action: TrackedAction,
    pr: NormalizedPR,
    { headSha = pr.headSha, job }: { headSha?: string; job?: JobType } = {},
  ) => {
    dispatch({ type: "started", prId: pr.id, action });
    let result: ActionResult;
    try {
      result = await act({ action, pr, headSha, job });
    } catch (error) {
      log("warn", `action.${action}`, errorCode(error));
      result = { ok: false, failure: { code: "failed" } };
    }
    dispatch({ type: "finished", prId: pr.id, result });
    if (result.ok)
      setDialog((open) =>
        open?.prId === pr.id && open.kind === action ? null : open,
      );
  };
  const run =
    (action: TrackedAction) =>
    ({ pr }: TriageRow) =>
      void start(action, pr);
  const open =
    (kind: OpenDialog["kind"]) =>
    ({ pr }: TriageRow) =>
      setDialog({ kind, prId: pr.id });
  const openOverlay =
    (kind: RowOverlay) =>
    ({ pr }: TriageRow) =>
      setOverlay({ kind, prId: pr.id });
  const toggleFavorite = ({ pr }: TriageRow) =>
    onUiChange({ favorites: toggle(ui.favorites, pr.id) });

  const dialogPr = list?.prs.find(({ id }) => id === dialog?.prId);
  const dismiss = (prId: string) => dispatch({ type: "dismissed", prId });
  const confirmProps = dialogPr && {
    pr: dialogPr,
    entry: actions[dialogPr.id],
    onCancel: () => {
      dismiss(dialogPr.id);
      setDialog(null);
    },
    onRefresh: () => {
      dismiss(dialogPr.id);
      refresh();
    },
  };

  return (
    <div ref={keyboard.ref}>
      <LiveRegion data={data} now={now} />
      <TriageView
        {...viewProps}
        data={data}
        filters={ui}
        onFiltersChange={changeFilters}
        onStatClick={(stat) =>
          changeFilters({ stat: toggleStat(ui.stat, stat) })
        }
        onClearFilters={() =>
          changeFilters({
            tab: "all",
            stat: "all",
            hideDrafts: false,
            search: "",
          })
        }
        onRefresh={refresh}
        collapsedGroups={collapsedGroups}
        onToggleGroup={(name) =>
          setCollapsedGroups(toggle(collapsedGroups, name))
        }
        onShowMore={(name) =>
          onUiChange({ expandedGroups: [...ui.expandedGroups, name] })
        }
        selectedIds={selectedIds}
        onSelectionChange={setSelectedIds}
        onToggleFavorite={toggleFavorite}
        notice={
          <CloudLockedStrip
            capabilities={capabilities}
            product={product}
            onConnect={onConnect}
          />
        }
        menuItems={(row) => {
          const base = baseMenuItems(row, {
            onCopyLink: ({ pr }) => onCopy(pr.url),
            onToggleFavorite: toggleFavorite,
            onMute: ({ pr }) =>
              onUiChange({ mutes: { ...ui.mutes, [pr.id]: pr.updatedAt } }),
            onHideRepo: onHideRepo && (({ pr }) => onHideRepo(pr.repo)),
          });
          return actionMenuItems(
            checksMenuItems(base, row, {
              canRerun: ci.rerun !== undefined,
              onOpen: () => open("checks")(row),
            }),
            menuItems(row, capabilities, {
              isNarrow,
              entry: actions[row.pr.id],
            }),
            row,
            primaryAction(row, capabilities),
            {
              sendAgent: openOverlay("jobs"),
              viewRun: onViewRun,
              quickUpdate: run("quickUpdate"),
              merge: open("merge"),
              fixInCloud: openOverlay("lockedHint"),
            },
          );
        }}
        renderActions={(row) => {
          const { id } = row.pr;
          return (
            <RowActions
              row={row}
              primary={primaryAction(row, capabilities)}
              secondary={secondaryAction(row, capabilities)}
              // The open dialog shows the result itself.
              entry={
                dialog?.prId === id && dialog.kind !== "checks"
                  ? undefined
                  : actions[id]
              }
              handlers={{
                fix: run("fix"),
                viewRun: onViewRun,
                quickUpdate: run("quickUpdate"),
                markReady: run("markReady"),
                merge: open("merge"),
                review: ({ pr }) => window.open(pr.url, "_blank"),
                security: onSecurity,
                approve: open("approve"),
                sendAgent: ({ pr }, job) =>
                  void start("sendAgent", pr, { job }),
              }}
              isNarrow={isNarrow}
              overlay={overlay?.prId === id ? overlay.kind : null}
              onOverlayChange={(kind) => setOverlay(kind && { prId: id, kind })}
              onDismissFailure={() => dismiss(id)}
              product={product}
              onConnect={onConnect}
            />
          );
        }}
      />

      {confirmProps && dialog?.kind === "merge" && (
        <MergeConfirmDialog
          {...confirmProps}
          readiness={mergeReadiness(confirmProps.pr)}
          onMerge={(headSha) =>
            void start("merge", confirmProps.pr, { headSha })
          }
        />
      )}
      {confirmProps && dialog?.kind === "approve" && (
        <ApproveConfirmDialog
          {...confirmProps}
          onConfirm={(headSha) =>
            void start("approve", confirmProps.pr, { headSha })
          }
        />
      )}
      {dialogPr && dialog?.kind === "checks" && (
        <ChecksDialog pr={dialogPr} ci={ci} onClose={() => setDialog(null)} />
      )}
      {showsShortcuts && (
        <ShortcutDialog onClose={() => setShowsShortcuts(false)} />
      )}
    </div>
  );
}
