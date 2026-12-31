import {
  buildTriage,
  fixtureNow,
  fixturePRs,
  fixtureUiState,
  fixtureViewer,
  type GroupName,
  type NormalizedPR,
  type RunInfo,
  type TriageUiState,
  toggleStat,
} from "@foreman-app/core";
import { Heading, SegmentedControl, Stack } from "@primer/react";
import { useState } from "react";
// The integration step swaps this for "@foreman-app/ui" once the barrel exports triage.
// eslint-disable-next-line import-x/no-relative-packages -- the ui barrel does not export triage yet
import * as Triage from "../../../../../packages/ui/src/triage";

const now = fixtureNow;
const before = (minutes: number) =>
  new Date(now.getTime() - minutes * 60_000).toISOString();

const run = { id: "run", where: "local" } as const;
const runs: RunInfo[] = [
  { ...run, state: "queued", position: 1 },
  { ...run, state: "running", startedAt: before(6) },
  { ...run, state: "blocked" },
  { ...run, state: "failed" },
  { ...run, state: "succeeded" },
  { ...run, state: "cancelled" },
  { ...run, state: "interrupted" },
];
const statuses: Triage.Status[] = [
  "broken",
  "needsYou",
  "ready",
  "waiting",
  "draft",
];

const dataStates = [
  "ready",
  "empty",
  "loading",
  "rateLimited",
  "disconnected",
] as const;
type DataState = (typeof dataStates)[number];
const titles: Record<DataState, string> = {
  ready: "Ready",
  empty: "Empty",
  loading: "Loading",
  rateLimited: "Rate limited",
  disconnected: "Disconnected",
};

const ignore = () => {};

function toData(
  state: DataState,
  ui: TriageUiState,
  onReconnect: () => void,
): Triage.TriageData {
  const view = (prs: readonly NormalizedPR[]) =>
    buildTriage(prs, fixtureViewer, ui, now);
  switch (state) {
    case "ready":
      return { state, view: view(fixturePRs), updatedAt: before(0) };
    case "empty":
      return { state: "ready", view: view([]), updatedAt: before(0) };
    case "loading":
      return { state };
    case "rateLimited":
      return {
        state,
        view: view(fixturePRs),
        updatedAt: before(4),
        retryAt: new Date(now.getTime() + 161_000).toISOString(),
      };
    case "disconnected":
      return { state, onReconnect };
  }
}

const toggle = <T,>(list: readonly T[], item: T) =>
  list.includes(item)
    ? list.filter((other) => other !== item)
    : [...list, item];

/** The whole triage screen on fixtures, plus every run badge and status. */
export function TriagePage() {
  const [state, setState] = useState<DataState>("ready");
  const [ui, setUi] = useState<TriageUiState>(fixtureUiState);
  const [collapsed, setCollapsed] = useState<GroupName[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [draftReviews, setDraftReviews] = useState(false);
  const [autoUpdate, setAutoUpdate] = useState(false);

  const patch = (change: Partial<TriageUiState>) =>
    setUi((current) => ({ ...current, ...change }));
  const toggleFavorite = ({ pr }: { pr: NormalizedPR }) =>
    patch({ favorites: toggle(ui.favorites, pr.id) });

  return (
    <Stack padding="normal">
      <SegmentedControl
        aria-label="Data state"
        onChange={(index) => setState(dataStates[index] ?? "ready")}
      >
        {dataStates.map((name) => (
          <SegmentedControl.Button key={name} selected={name === state}>
            {titles[name]}
          </SegmentedControl.Button>
        ))}
      </SegmentedControl>

      <Triage.TriageView
        data={toData(state, ui, () => setState("ready"))}
        now={now}
        org="tallgrass"
        product="Foreman"
        filters={ui}
        onFiltersChange={patch}
        onStatClick={(stat) => patch({ stat: toggleStat(ui.stat, stat) })}
        onClearFilters={() =>
          patch({ tab: "all", stat: "all", hideDrafts: false, search: "" })
        }
        onRefresh={ignore}
        collapsedGroups={collapsed}
        onToggleGroup={(name) => setCollapsed(toggle(collapsed, name))}
        onShowMore={(name) =>
          patch({ expandedGroups: [...ui.expandedGroups, name] })
        }
        selectedIds={selectedIds}
        onSelectionChange={setSelectedIds}
        onToggleFavorite={toggleFavorite}
        menuItems={(row) =>
          Triage.baseMenuItems(row, {
            onCopyLink: ignore,
            onToggleFavorite: toggleFavorite,
            onMute: ({ pr }) =>
              patch({ mutes: { ...ui.mutes, [pr.id]: pr.updatedAt } }),
            onHideRepo: ignore,
          })
        }
        roleNotes={({ role, isFavorite }) => [
          "everyone",
          ...(role === "reviewer" ? (["collaborator"] as const) : []),
          ...(isFavorite ? (["favoriteRepo"] as const) : []),
        ]}
        onNewIssue={ignore}
        draftReviews={{ checked: draftReviews, onChange: setDraftReviews }}
        autoUpdate={{ checked: autoUpdate, onChange: setAutoUpdate }}
        onAccessClick={ignore}
        onNeedsUpdatingClick={ignore}
      />

      <Heading as="h2" variant="small">
        Run states on a row
      </Heading>
      <Stack direction="horizontal" wrap="wrap">
        {runs.map((item) => (
          <Triage.RunBadge key={item.state} run={item} now={now} />
        ))}
      </Stack>
      <Heading as="h2" variant="small">
        Statuses
      </Heading>
      <Stack direction="horizontal" wrap="wrap">
        {statuses.map((status) => (
          <Triage.StatusDot key={status} status={status} />
        ))}
      </Stack>
    </Stack>
  );
}
