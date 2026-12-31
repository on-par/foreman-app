import type * as ui from "@foreman-app/ui";
import {
  CopilotIcon,
  OrganizationIcon,
  SparkleFillIcon,
} from "@primer/octicons-react";

export const org = "tallgrass";

export const githubAccounts = [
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

export const harnessLogins = [
  { id: "codex", label: "Codex login" },
  { id: "opencode", label: "OpenCode login" },
  { id: "claude-code", label: "Claude Code login", status: "signedOut" },
  { id: "copilot", label: "Copilot login", status: "unknown" },
] as const;

const install = (id: string) => ({
  command: `official install command for ${id}`,
  docsUrl: `https://example.com/${id}`,
});

export const harnesses: ui.Harness[] = [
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

type AccountFixture = Omit<ui.ShellAccount, "active" | "status"> & {
  status?: ui.AccountStatus;
};

/** The accounts with one of them active, and connected unless they say so. */
export const withState = (
  accounts: readonly AccountFixture[],
  activeId: string,
): ui.ShellAccount[] =>
  accounts.map((account) => ({
    ...account,
    status: account.status ?? "connected",
    active: account.id === activeId,
  }));
