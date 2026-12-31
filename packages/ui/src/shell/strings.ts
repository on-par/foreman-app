import type { AccountKind, AccountStatus } from "./AccountSwitcher";
import type { HarnessState } from "./HarnessPicker";
import type { NavItem } from "./SideNav";

const status: Record<AccountStatus, string> = {
  connected: "Signed in",
  expired: "Token expired",
  signedOut: "Signed out",
  unknown: "Sign-in unknown",
};

const nav: Record<NavItem, string> = {
  pullRequests: "Pull requests",
  issues: "Issues",
  runs: "Runs",
  repos: "Repos",
  settings: "Settings",
};

/** What the row asks for when the account is not connected. */
type Prompts = Record<Exclude<AccountStatus, "connected">, string>;

const accounts: Record<
  AccountKind,
  { pill: string; heading: string; add: string; prompts: Prompts }
> = {
  github: {
    pill: "GitHub account",
    heading: "GitHub accounts",
    add: "Add GitHub account",
    prompts: {
      expired: "Token expired",
      signedOut: "Sign in",
      unknown: "Check",
    },
  },
  harnessLogin: {
    pill: "Harness login",
    heading: "Harness logins",
    add: "Add harness login",
    prompts: { expired: "Sign in", signedOut: "Sign in", unknown: "Check" },
  },
};

const harnessState: Record<HarnessState, string> = {
  ready: "Installed · signed in",
  signinUnknown: "Installed",
  notInstalled: "Not installed on this computer",
};

export const strings = {
  navLabel: "Main",
  nav,
  expandNav: "Expand navigation",
  collapseNav: "Collapse navigation",
  collapse: "Collapse",
  viewSwitchLabel: "View",

  organization: "Organization",
  jobs: (unread: number) => (unread > 0 ? `Jobs, ${unread} unread` : "Jobs"),
  agentChat: "Agent chat",
  settings: "Settings",

  none: "None",
  status,
  accounts,
  switchOrganization: "Switch organization",
  harnessLoginsNote:
    "Each profile keeps its own harness logins. Switching only affects new jobs.",

  harness: "Harness",
  harnessSubheading: "Runs the agent",
  harnessState,
  install: "Install",
  installTitle: (harness: string) => `Install ${harness}`,
  installNote: "Copy it and run it yourself. The app never runs installers.",
  copy: "Copy",
  docs: "Docs",
  addHarness: "Add a harness",
  addHarnessDetail: "Any command line harness that runs on this computer",
  harnessNote: "New jobs use this harness. Running jobs keep theirs.",
};
