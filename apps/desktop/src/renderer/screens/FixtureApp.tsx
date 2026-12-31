import {
  type Capabilities,
  fixtureActiveJobs,
  fixtureEndedJobs,
  fixtureIssues,
  fixtureNow,
  fixturePRs,
  fixtureUiState,
  fixtureViewer,
  jobsMenu,
} from "@foreman-app/core";
import {
  AccountSwitcher,
  AgentChatDrawer,
  AppShell,
  HarnessPicker,
  JobsMenu,
  type NavItem,
  SideNav,
  TopBar,
  type View,
  ViewSwitch,
} from "@foreman-app/ui";
import { useRef, useState } from "react";
import { errorCode, log } from "../../shared/log";
import { act, ci, createTracker, loadTriage } from "../fixtures/adapters";
import { ledgerApi } from "../fixtures/chat";
import {
  githubAccounts,
  harnesses,
  harnessLogins,
  org,
  withState,
} from "../fixtures/shell";
import { useFixtureChat } from "../fixtures/useFixtureChat";
import { IssuesScreen } from "./IssuesScreen";
import { TriageScreen } from "./TriageScreen";
import { useNavCollapsed } from "./useNavCollapsed";

const product = "Foreman";
const repos = [{ owner: org, name: "ledger-web" }, ledgerApi] as const;

/** For controls whose feature does not exist yet, so the screens are complete. */
const ignore = () => {};

const copy = (text: string) => {
  navigator.clipboard.writeText(text).catch((error: unknown) => {
    log("warn", "clipboard.write", errorCode(error));
  });
};

/**
 * The whole app on made-up data, at `#/fixtures`. A scenario such as
 * `#/fixtures/rateLimited` is what the next refresh brings.
 */
export default function FixtureApp({ hash }: { hash: string }) {
  const [view, setView] = useState<View>("pullRequests");
  const [navCollapsed, toggleNav] = useNavCollapsed();
  const [ui, setUi] = useState(fixtureUiState);
  const [draftReviews, setDraftReviews] = useState(false);
  const [autoUpdate, setAutoUpdate] = useState(false);
  const [account, setAccount] = useState("mrivera-dev");
  const [login, setLogin] = useState("codex");
  const [harnessId, setHarnessId] = useState("codex");
  const [issues] = useState(createTracker);
  const [isJobsRead, setIsJobsRead] = useState(false);
  const [showsJobs, setShowsJobs] = useState(false);
  const [showsChat, setShowsChat] = useState(false);
  const chat = useFixtureChat();
  const bell = useRef<HTMLButtonElement>(null);

  const capabilities: Capabilities = {
    cloudRuns: hash.endsWith("/locked") ? "locked" : "absent",
    agentChat: "on",
  };
  const jobs = jobsMenu(
    [...fixtureActiveJobs, ...fixtureEndedJobs].map((job) => ({
      ...job,
      unread: job.unread && !isJobsRead,
    })),
  );
  const harness = harnesses.find(({ id }) => id === harnessId)?.name ?? "";
  const toggleChat = () => setShowsChat(!showsChat);
  const open = (item: View) => () => setView(item);
  const openItems: Record<NavItem, () => void> = {
    pullRequests: open("pullRequests"),
    issues: open("issues"),
    runs: ignore,
    repos: ignore,
    settings: ignore,
  };
  const shared = {
    now: fixtureNow,
    leading: <ViewSwitch view={view} onChange={setView} />,
    onToggleNav: toggleNav,
    onToggleChat: toggleChat,
  };

  return (
    <AppShell
      topBar={
        <TopBar
          brand={product}
          org={org}
          onSwitchOrg={ignore}
          jobsUnread={jobs.unread}
          jobsButtonRef={bell}
          onOpenJobs={() => setShowsJobs(!showsJobs)}
          onOpenChat={toggleChat}
          onOpenSettings={ignore}
        >
          <AccountSwitcher
            kind="github"
            accounts={withState(githubAccounts, account)}
            onSelect={setAccount}
            onAdd={ignore}
            org={org}
            onSwitchOrg={ignore}
          />
          <AccountSwitcher
            kind="harnessLogin"
            accounts={withState(harnessLogins, login)}
            profile={org}
            onSelect={setLogin}
            onAdd={ignore}
          />
          <HarnessPicker
            harnesses={harnesses}
            selectedId={harnessId}
            onSelect={setHarnessId}
            onCopy={copy}
            onAddHarness={ignore}
          />
        </TopBar>
      }
      sideNav={
        <SideNav
          collapsed={navCollapsed}
          onToggle={toggleNav}
          current={view}
          onOpen={openItems}
          counts={{
            pullRequests: fixturePRs.length,
            issues: fixtureIssues.length,
          }}
        />
      }
      drawer={
        showsChat && (
          <AgentChatDrawer
            {...chat}
            harness={harness}
            profile={org}
            exampleRepo={ledgerApi.name}
            canAct
            onClose={() => setShowsChat(false)}
          />
        )
      }
    >
      {view === "issues" ? (
        <IssuesScreen
          {...shared}
          repos={repos}
          tracker={issues.tracker}
          harness={harness}
          onImplement={issues.implement}
          onAttach={ignore}
        />
      ) : (
        <TriageScreen
          {...shared}
          org={org}
          product={product}
          viewer={fixtureViewer}
          capabilities={capabilities}
          ui={ui}
          onUiChange={(change) =>
            setUi((current) => ({ ...current, ...change }))
          }
          load={loadTriage}
          act={act}
          ci={ci}
          onCopy={copy}
          onHideRepo={ignore}
          onViewRun={() => setShowsJobs(true)}
          onReconnect={() => {
            location.hash = "#/fixtures";
          }}
          onSecurity={ignore}
          onConnect={ignore}
          onNewIssue={ignore}
          onAccessClick={ignore}
          onNeedsUpdatingClick={ignore}
          draftReviews={{ checked: draftReviews, onChange: setDraftReviews }}
          autoUpdate={{ checked: autoUpdate, onChange: setAutoUpdate }}
          roleNotes={({ role, isFavorite }) => [
            "everyone",
            ...(role === "reviewer" ? (["collaborator"] as const) : []),
            ...(isFavorite ? (["favoriteRepo"] as const) : []),
          ]}
        />
      )}
      <JobsMenu
        open={showsJobs}
        onClose={() => setShowsJobs(false)}
        anchorRef={bell}
        menu={jobs}
        now={fixtureNow}
        onOpenJob={() => setShowsJobs(false)}
        onMarkAllRead={() => setIsJobsRead(true)}
        history={{ count: 151, onShow: ignore }}
      />
    </AppShell>
  );
}
