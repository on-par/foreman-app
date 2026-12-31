import type { ChatAction, ChatMessage } from "@foreman-app/ui";

export const ledgerApi = { owner: "tallgrass", name: "ledger-api" };
export const chatMessages: ChatMessage[] = [
  {
    id: "1",
    role: "user",
    text: "Update branches behind main on all my PRs in ledger-api.",
  },
  {
    id: "2",
    role: "agent",
    text: "I checked `ledger-api`. Two of your PRs are behind main and can be updated. Nothing will be pushed until you confirm.",
  },
];

export const chatAction: ChatAction = {
  id: "update",
  kind: "updateBranches",
  prs: [
    {
      id: "tallgrass/ledger-api#212",
      repo: ledgerApi,
      number: 212,
      headBranch: "mr/webhook-retry",
      baseBranch: "main",
    },
    {
      id: "tallgrass/ledger-api#226",
      repo: ledgerApi,
      number: 226,
      headBranch: "mr/audit-log",
      baseBranch: "main",
    },
  ],
};
