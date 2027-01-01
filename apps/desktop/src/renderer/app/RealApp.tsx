import {
  type Capabilities,
  type HarnessStatus,
  jobsMenu,
  type ProfileSummary,
} from "@foreman-app/core";
import {
  AccountSwitcher,
  AppShell,
  CloudPanel,
  ConnectPanel,
  type Harness,
  HarnessPicker,
  JobsMenu,
  type NavItem,
  type ShellAccount,
  SideNav,
  TopBar,
  ViewSwitch,
} from "@foreman-app/ui";
import { Heading, Link } from "@primer/react";
import { useEffect, useRef, useState } from "react";
import { errorCode, log } from "../../shared/log";
import { useActions } from "../data/actions";
import { useCloud } from "../data/cloud";
import { useEnv } from "../data/env";
import { useJobs } from "../data/jobs";
import { useProfiles } from "../data/profiles";
import { useTriage } from "../data/triage";
import { IssuesScreen } from "../screens/IssuesScreen";
import { TriageScreen } from "../screens/TriageScreen";
import { useNavCollapsed } from "../screens/useNavCollapsed";

const product = "Foreman";

const copy = (text: string) => {
  navigator.clipboard.writeText(text).catch((error: unknown) => {
    log("warn", "clipboard.write", errorCode(error));
  });
};

const toAccount = (profile: ProfileSummary): ShellAccount => ({
  id: profile.id,
  label: profile.login ?? profile.name,
  sublabel: profile.login ? profile.name : undefined,
  status: profile.status,
  active: profile.active,
});

const toHarness = (status: HarnessStatus): Harness => {
  const { id, name } = status;
  return status.installed
    ? { id, name, state: status.signedIn === true ? "ready" : "signinUnknown" }
    : { id, name, state: "notInstalled", install: status.install };
};

/** Every relative time and countdown follows it. */
function useNow() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);
  return now;
}

/** The app on real data. Each hook in `data/` owns one area of it. */
export function RealApp() {
  const env = useEnv();
  const { profiles, active, setActive, startConnect, connect } = useProfiles();
  const [chosenHarness, setChosenHarness] = useState<string>();
  const harness =
    env.harnesses.find(({ id }) => id === chosenHarness) ??
    env.harnesses.find(({ installed }) => installed);
  const triage = useTriage(active);
  const actions = useActions(active, harness?.id ?? null);
  const { jobs, cancel, markAllRead } = useJobs();
  const cloud = useCloud();

  const now = useNow();
  const [view, setView] = useState<NavItem>("pullRequests");
  const [navCollapsed, toggleNav] = useNavCollapsed();
  const [showsJobs, setShowsJobs] = useState(false);
  const bell = useRef<HTMLButtonElement>(null);

  const menu = jobsMenu(jobs);
  const capabilities: Capabilities = {
    cloudRuns: cloud.panel.status.cloudRuns,
    agentChat: "off",
  };
  const open = (item: NavItem) => () => setView(item);
  const openItems: Partial<Record<NavItem, () => void>> = active
    ? {
        pullRequests: open("pullRequests"),
        issues: open("issues"),
        runs: capabilities.cloudRuns === "absent" ? undefined : open("runs"),
      }
    : {};

  const content = () => {
    if (connect) return <Welcome connect={connect} />;
    if (!active) return null; // The profiles are still loading.
    if (view === "runs") return <CloudPanel {...cloud.panel} />;

    const shared = {
      now,
      leading: (
        <ViewSwitch
          view={view === "issues" ? "issues" : "pullRequests"}
          onChange={setView}
        />
      ),
      onToggleNav: toggleNav,
      onToggleChat: () => {}, // Agent chat is off.
    };
    if (view === "issues") {
      const [first, ...others] = triage.repos;
      if (!first)
        return (
          <section className="fm-card fm-empty" aria-label="Issues">
            {shared.leading}
            <h2>No repositories yet</h2>
          </section>
        );
      return (
        <IssuesScreen
          key={triage.key}
          {...shared}
          repos={[first, ...others]}
          tracker={{ ...triage.tracker, comment: actions.comment }}
          harness={harness?.name ?? "an agent"}
          onImplement={actions.implement}
        />
      );
    }
    return (
      <TriageScreen
        key={triage.key}
        {...shared}
        org={active.name}
        product={product}
        viewer={triage.viewer}
        capabilities={capabilities}
        ui={triage.ui}
        onUiChange={triage.onUiChange}
        load={triage.load}
        live={triage.live}
        autoUpdate={triage.autoUpdate}
        act={actions.act}
        ci={{ ...triage.ci, rerun: actions.rerun ?? undefined }}
        onCopy={copy}
        onViewRun={() => setShowsJobs(true)}
        offersAgentJobs={false} // The run engine only does Fix and Implement.
        onReconnect={startConnect}
        onConnect={open("runs")}
      />
    );
  };

  return (
    <AppShell
      topBar={
        <TopBar
          brand={product}
          jobsUnread={menu.unread}
          jobsButtonRef={bell}
          onOpenJobs={() => setShowsJobs(!showsJobs)}
        >
          {profiles.length > 0 && (
            <AccountSwitcher
              kind="github"
              accounts={profiles.map(toAccount)}
              onSelect={setActive}
              onAdd={startConnect}
            />
          )}
          {env.harnesses.length > 0 && (
            <HarnessPicker
              harnesses={env.harnesses.map(toHarness)}
              selectedId={harness?.id ?? ""}
              onSelect={setChosenHarness}
              onCopy={copy}
            />
          )}
        </TopBar>
      }
      sideNav={
        <SideNav
          collapsed={navCollapsed}
          onToggle={toggleNav}
          current={view}
          onOpen={openItems}
        />
      }
    >
      {content()}
      <JobsMenu
        open={showsJobs}
        onClose={() => setShowsJobs(false)}
        anchorRef={bell}
        menu={menu}
        now={now}
        onCancelJob={cancel}
        onMarkAllRead={markAllRead}
      />
    </AppShell>
  );
}

/** The first page, until an account is connected. */
function Welcome({
  connect,
}: {
  connect: NonNullable<ReturnType<typeof useProfiles>["connect"]>;
}) {
  const [version, setVersion] = useState<string>();
  useEffect(() => {
    window.foreman.invoke("app:getVersion").then(setVersion, (error) => {
      log("warn", "app.version", errorCode(error));
    });
  }, []);

  return (
    <div className="fm-empty">
      <Heading as="h1">{product}</Heading>
      <ConnectPanel {...connect} />
      {version && <p className="fm-muted">Version {version}</p>}
      {import.meta.env.DEV && (
        <p>
          <Link href="#/fixtures">App on fixtures</Link>
          {" · "}
          <Link href="#/gallery">Component gallery</Link>
        </p>
      )}
    </div>
  );
}
