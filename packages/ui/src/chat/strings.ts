import type { ChatAction } from "./ChatConfirmCard";

const branches = (count: number) =>
  count === 1 ? "1 branch" : `${count} branches`;

/** What the confirm card says for each kind of action. */
const actions: Record<
  ChatAction["kind"],
  (prs: ChatAction["prs"]) => {
    title: string;
    description: string;
    confirm: string;
  }
> = {
  updateBranches: (prs) => {
    const [base, ...otherBases] = new Set(prs.map((pr) => pr.baseBranch));
    const target =
      base === undefined || otherBases.length > 0 ? "its base branch" : base;
    return {
      title: `Update ${branches(prs.length)}?`,
      description: `This brings each branch up to date with ${target} and pushes the result.`,
      confirm: `Update ${branches(prs.length)}`,
    };
  },
};

export const strings = {
  title: "Agent chat",
  beta: "Beta",
  newChat: "New chat",
  close: "Close",
  intro:
    "Ask about your PRs. It uses the same AI login as jobs. Its shell is read only. With Settings › Beta › Let chat take actions on, it can also update your branches.",
  try: "Try",
  examples: (repo: string) => [
    "What is blocking this PR?",
    `Update branches behind main on all my PRs in ${repo}.`,
  ],
  messages: "Messages",
  you: "You",
  thinking: "Thinking…",
  error: "Something went wrong.",
  tryAgain: "Try again",
  actions,
  notNow: "Not now",
  untilConfirm: "Read only until you confirm. Nothing changes without your OK.",
  readOnly:
    "Chat is read-only. To let it take actions, turn on Settings › Beta › Let chat take actions.",
  message: "Message",
  placeholder: (harness: string) =>
    `Ask ${harness}… (Enter to send, Shift+Enter for a new line)`,
  send: "Send",
  login: (harness: string, profile: string) =>
    `${harness} · ${profile} profile`,
};
