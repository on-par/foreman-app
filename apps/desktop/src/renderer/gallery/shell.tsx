import * as shell from "@foreman-app/ui";
import { Text } from "@primer/react";
import { useState } from "react";
import {
  githubAccounts,
  harnesses,
  harnessLogins,
  org,
  withState,
} from "../fixtures/shell";

/** The whole shell with every optional control wired. */
export function ShellPage() {
  const [collapsed, setCollapsed] = useState(true);
  const [current, setCurrent] = useState<shell.NavItem>("pullRequests");
  const [account, setAccount] = useState("mrivera-dev");
  const [login, setLogin] = useState("codex");
  const [harness, setHarness] = useState("codex");
  const [lastAction, setLastAction] = useState("none");

  const act = (name: string) => () => {
    setLastAction(name);
  };
  const open = (item: shell.NavItem) => () => {
    setCurrent(item);
  };

  return (
    <shell.AppShell
      topBar={
        <shell.TopBar
          brand="Foreman"
          org={org}
          onSwitchOrg={act("switch organization")}
          jobsUnread={2}
          onOpenJobs={act("open jobs")}
          onOpenChat={act("open chat")}
          onOpenSettings={act("open settings")}
        >
          <shell.AccountSwitcher
            kind="github"
            accounts={withState(githubAccounts, account)}
            onSelect={setAccount}
            onAdd={act("add GitHub account")}
            org={org}
            onSwitchOrg={act("switch organization")}
          />
          <shell.AccountSwitcher
            kind="harnessLogin"
            accounts={withState(harnessLogins, login)}
            profile={org}
            onSelect={setLogin}
            onAdd={act("add harness login")}
          />
          <shell.HarnessPicker
            harnesses={harnesses}
            selectedId={harness}
            onSelect={setHarness}
            onCopy={(text) => {
              setLastAction(`copy "${text}"`);
            }}
            onAddHarness={act("add a harness")}
          />
        </shell.TopBar>
      }
      sideNav={
        <shell.SideNav
          collapsed={collapsed}
          onToggle={() => {
            setCollapsed(!collapsed);
          }}
          current={current}
          onOpen={{
            pullRequests: open("pullRequests"),
            issues: open("issues"),
            runs: open("runs"),
            repos: open("repos"),
            settings: open("settings"),
          }}
          counts={{ pullRequests: 13, issues: 14, runs: 2, repos: 3 }}
        />
      }
    >
      <shell.ViewSwitch
        view={current === "issues" ? "issues" : "pullRequests"}
        onChange={setCurrent}
      />
      <p>
        <Text size="small">Last action: {lastAction}</Text>
      </p>
    </shell.AppShell>
  );
}
