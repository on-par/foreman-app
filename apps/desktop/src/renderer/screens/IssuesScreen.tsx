import {
  type ActionResult,
  agentStatus,
  defaultTriageUiState,
  type IssueDetail as Issue,
  type IssuePage,
  issueRows,
  type NormalizedIssue,
  type TrackerProvider,
} from "@foreman-app/core";
import {
  type Intent,
  IssueDetail,
  IssuesView,
  type IssuesViewProps,
  ShortcutDialog,
  useTriageKeyboard,
} from "@foreman-app/ui";
import { useRef, useState } from "react";
import { errorCode, log } from "../../shared/log";
import { useLoad } from "./useLoad";

export interface IssuesScreenProps
  extends Pick<IssuesViewProps, "now" | "leading"> {
  /** At least one. The first is shown first. */
  repos: readonly [Issue["repo"], ...Issue["repo"][]];
  tracker: TrackerProvider;
  harness: string;
  onImplement: (issue: Issue, notes: string) => Promise<ActionResult>;
  onAttach?: () => void;
  onToggleNav: () => void;
  onToggleChat: () => void;
}

/** Shortcuts that act on a pull request row or tab. */
const unavailable: Intent[] = [
  "down",
  "up",
  "primary",
  "open",
  "menu",
  "favorite",
  "select",
  "tabAll",
  "tabMine",
  "tabReviewing",
  "tabFavorites",
];
/** The search looks only through what has loaded, so load more than one page. */
const MAX_PAGES = 4;

async function loadPages(
  tracker: TrackerProvider,
  repo: Issue["repo"],
): Promise<IssuePage> {
  let page = await tracker.listIssues({ repo });
  for (let count = 1; page.nextCursor !== null && count < MAX_PAGES; count++) {
    const { items } = page;
    page = await tracker.listIssues({ repo, cursor: page.nextCursor });
    page = { ...page, items: [...items, ...page.items] };
  }
  // An issue that changes in the meantime moves to another page.
  const items = [
    ...new Map(page.items.map((item) => [item.id, item])).values(),
  ];
  return { ...page, items };
}

const nameOf = ({ owner, name }: Issue["repo"]) => `${owner}/${name}`;

/** The issues list and the open issue over a tracker adapter. */
export function IssuesScreen({
  now,
  leading,
  repos,
  tracker,
  harness,
  onImplement,
  onAttach,
  onToggleNav,
  onToggleChat,
}: IssuesScreenProps) {
  const [repo, setRepo] = useState(repos[0]);
  const [page, setPage] = useState<IssuePage | null>(null);
  const [problem, setProblem] = useState<IssuesViewProps["problem"]>(null);
  const [search, setSearch] = useState("");
  const [issue, setIssue] = useState<Issue | null>(null);
  const [showsShortcuts, setShowsShortcuts] = useState(false);

  /** Counts opens, so a slow issue never replaces one asked for later. */
  const newestOpen = useRef(0);

  const load = useLoad(
    "issues.load",
    nameOf(repo),
    async () => {
      try {
        return await loadPages(tracker, repo);
      } catch (error) {
        log("warn", "issues.load", errorCode(error));
        return null;
      }
    },
    (next) => {
      if (next) setPage(next);
      setProblem(next ? null : "load");
    },
  );
  const refresh = () => {
    setProblem(null);
    load();
  };
  // Issues have no rows for the shortcuts to act on, only the shared keys.
  const keyboard = useTriageKeyboard({
    data: { state: "loading" },
    collapsedGroups: [],
    filters: { ...defaultTriageUiState, search },
    onFiltersChange: (change) => {
      if (change.search !== undefined) setSearch(change.search);
    },
    onRefresh: refresh,
    onShowShortcuts: () => setShowsShortcuts(true),
    onToggleNav,
    onToggleChat,
  });

  const open = async (ref: NormalizedIssue) => {
    const request = ++newestOpen.current;
    setProblem(null);
    try {
      const opened = await tracker.getIssue(ref);
      if (request === newestOpen.current) setIssue(opened);
    } catch (error) {
      log("warn", "issues.open", errorCode(error));
      if (request === newestOpen.current) setProblem("open");
    }
  };
  const comment = async (ref: Issue, body: string): Promise<ActionResult> => {
    try {
      await tracker.comment(ref, body);
      return { ok: true };
    } catch (error) {
      log("warn", "issues.comment", errorCode(error));
      return { ok: false, failure: { code: "failed" } };
    }
  };
  const implement = async (
    ref: Issue,
    notes: string,
  ): Promise<ActionResult> => {
    try {
      const result = await onImplement(ref, notes);
      if (result.ok) refresh();
      return result;
    } catch (error) {
      log("warn", "issues.implement", errorCode(error));
      return { ok: false, failure: { code: "failed" } };
    }
  };
  // The list has the newest run of the open issue.
  const latest = page?.items.find(({ id }) => id === issue?.id) ?? issue;

  return (
    <div ref={keyboard.ref}>
      <IssuesView
        data={
          page
            ? {
                state: "ready",
                rows: issueRows(page.items, search),
                openCount: page.totalCount,
              }
            : { state: "loading" }
        }
        problem={problem}
        now={now}
        repo={nameOf(repo)}
        repos={repos.map(nameOf)}
        onRepoChange={(name) => {
          const next = repos.find((item) => nameOf(item) === name);
          if (!next || name === nameOf(repo)) return;
          newestOpen.current++;
          setRepo(next);
          setPage(null);
          setProblem(null);
        }}
        search={search}
        onSearchChange={setSearch}
        onRefresh={refresh}
        onOpen={(ref) => void open(ref)}
        leading={leading}
      />
      {issue && latest && (
        <IssueDetail
          issue={issue}
          status={agentStatus(latest.latestRun)}
          now={now}
          harness={harness}
          onClose={() => setIssue(null)}
          onComment={(body) => comment(issue, body)}
          onAttach={onAttach}
          onImplement={(_number, notes) => implement(issue, notes)}
        />
      )}
      {showsShortcuts && (
        <ShortcutDialog
          onClose={() => setShowsShortcuts(false)}
          unavailable={unavailable}
        />
      )}
    </div>
  );
}
