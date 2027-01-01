import type {
  CloudFailure,
  CloudRun,
  ConfirmationSummary,
} from "@foreman-app/core";

const states: Record<CloudRun["state"], string> = {
  queued: "Queued",
  running: "Running",
  blocked: "Needs an answer",
  succeeded: "Succeeded",
  failed: "Failed",
  cancelled: "Cancelled",
  interrupted: "Interrupted",
};

const confirmations: Partial<
  Record<ConfirmationSummary["action"], { title: string; confirm: string }>
> = {
  startCloudRun: { title: "Start cloud run?", confirm: "Start run" },
  removeFromCloudQueue: {
    title: "Remove from queue?",
    confirm: "Remove",
  },
};

export const strings = {
  title: "Cloud runs",
  needsAccount: (product: string) => `Cloud runs need a ${product} account.`,
  connect: (product: string) => `Connect ${product}`,
  disconnect: "Disconnect",
  cancel: "Cancel",

  keyLabel: "API key",
  keyHelp: (product: string) =>
    `Create a key in your ${product} account settings, then paste it here.`,
  keyPrivacy: "The app encrypts the key and keeps it on this computer.",
  keyInvalid: "Paste one key, with no spaces in it.",
  connecting: "Checking the key",
  connectSubmit: "Connect",

  repository: "Repository",
  noRepositories: "No repositories are connected.",
  issueNumber: "Issue number",
  start: "Start run",
  addToQueue: "Add to queue",
  queue: "Queue",
  queueEmpty: "The queue is empty.",
  remove: "Remove",
  removeLabel: (issue: number) => `Remove issue #${issue} from the queue`,
  runs: "Runs",
  runsEmpty: "There are no runs.",
  stop: "Stop",
  stopLabel: (run: string) => `Stop ${run}`,
  openPullRequest: "Open pull request",
  refresh: "Refresh",
  loading: "Loading",
  states,

  confirmation: (action: ConfirmationSummary["action"]) =>
    confirmations[action] ?? { title: "Confirm?", confirm: "Confirm" },
  failed: "That did not work. Try again.",
  /** The service's own words and status, with nothing added. */
  failure: ({ status, message }: CloudFailure) =>
    status === null ? message : `${message} (${status})`,
};
