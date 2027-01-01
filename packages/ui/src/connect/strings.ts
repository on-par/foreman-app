import type { ConnectFailure } from "@foreman-app/core";

const failures: Record<Exclude<ConnectFailure["code"], "cancelled">, string> = {
  notInstalled: "The GitHub CLI is not installed on this computer.",
  notLoggedIn: "The GitHub CLI is not signed in on this computer.",
  network: "GitHub did not answer. Check your connection, then try again.",
  ssoRequired: "Your organization asks you to authorize this login on GitHub.",
  rateLimited: "GitHub is limiting requests. Try again later.",
  failed: "The GitHub CLI could not finish. Update it, then try again.",
};

export const strings = {
  title: "Connect GitHub",
  chooseBody: "Connect a GitHub account to see your pull requests here.",
  privacy: "The GitHub CLI keeps your login. This app never sees it.",
  adopt: "Use my existing gh login",
  adopting: "Checking your login",
  connect: "Connect",
  close: "Not now",

  gitHubCli: "the GitHub CLI",
  installBody: "The app uses the GitHub CLI to reach GitHub.",
  checkAgain: "Check again",

  waitingTitle: "Sign in on GitHub",
  starting: "Asking GitHub for a one-time code",
  codeLabel: "One-time code",
  copyCode: "Copy code",
  waitingBody: "Open the page, enter the code, and approve the request.",
  open: "Open GitHub",
  cancel: "Cancel",

  signedOutTitle: "You are signed out of GitHub",
  signedOutBody: (login: string | null) =>
    login
      ? `Sign in as ${login} again to see your pull requests.`
      : "Sign in to see your pull requests.",
  reconnect: "Reconnect GitHub",

  failures,
  signInYourself:
    "You can also sign in from a terminal, then use your existing gh login here.",
  signInCommand: "gh auth login --web --scopes workflow",
  copyCommand: "Copy command",
};
