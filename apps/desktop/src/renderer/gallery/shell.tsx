import {
  CopilotIcon,
  OrganizationIcon,
  SparkleFillIcon,
} from "@primer/octicons-react";
import { Text } from "@primer/react";
import { useState } from "react";
// The integration step exports the shell from the package barrel and moves
// this import there.
// eslint-disable-next-line import-x/no-relative-packages
import * as shell from "../../../../../packages/ui/src/shell";

const org = "tallgrass";

const githubAccounts = [
  { id: "mrivera-dev", label: "mrivera-dev", sublabel: "Personal" },
  {
    id: "mrivera-tallgrass",
    label: "mrivera-tallgrass",
    sublabel: "Work, tallgrass org",
    icon: OrganizationIcon,
  },
  {
    id: "m-rivera-labs",
    label: "m-rivera-labs",
    sublabel: "Client work",
    status: "expired",
    icon: OrganizationIcon,
  },
] as const;

const harnessLogins = [
  { id: "codex", label: "Codex login" },
  { id: "opencode", label: "OpenCode login" },
  { id: "claude-code", label: "Claude Code login", status: "signedOut" },
  { id: "copilot", label: "Copilot login", status: "unknown" },
] as const;

const install = (id: string) => ({
  command: `official install command for ${id}`,
  docsUrl: `https://example.com/${id}`,
});

const harnesses: shell.Harness[] = [
  { id: "codex", name: "Codex", state: "ready" },
  { id: "opencode", name: "OpenCode", state: "ready" },
  {
    id: "claude-code",
    name: "Claude Code",
    state: "ready",
    icon: SparkleFillIcon,
  },
  {
    id: "copilot",
    name: "Copilot",
    state: "signinUnknown",
    icon: CopilotIcon,
  },
  { id: "pi", name: "Pi", state: "notInstalled", install: install("pi") },
  {
    id: "grok-build",
    name: "Grok Build",
    state: "notInstalled",
    install: { docsUrl: "https://example.com/grok-build" },
  },
];

type AccountFixture = Omit<shell.ShellAccount, "active" | "status"> & {
  status?: shell.AccountStatus;
};

const withState = (
  accounts: readonly AccountFixture[],
  activeId: string,
): shell.ShellAccount[] =>
  accounts.map((account) => ({
    ...account,
    status: account.status ?? "connected",
    active: account.id === activeId,
  }));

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
