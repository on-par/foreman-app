import type { NormalizedPR } from "@foreman-app/core";
import type { Intent } from "./keymap";

const shortcuts: Record<Intent, string> = {
  down: "Next pull request",
  up: "Previous pull request",
  primary: "Run the main action",
  open: "Open on GitHub",
  menu: "More actions",
  favorite: "Favorite or unfavorite",
  select: "Select or deselect",
  tabAll: "Show all",
  tabMine: "Show mine",
  tabReviewing: "Show reviewing",
  tabFavorites: "Show favorites",
  search: "Search",
  toggleNav: "Expand or collapse navigation",
  toggleChat: "Open or close chat",
  refresh: "Refresh",
  dismiss: "Close, or clear the search",
  help: "Keyboard shortcuts",
};

export const strings = {
  dialogTitle: "Keyboard shortcuts",
  shortcuts,
  /** Keys whose name is not what the keyboard shows. */
  keyNames: { Escape: "Esc" } as Partial<Record<string, string>>,
  row: ({ title, repo, number }: NormalizedPR) =>
    `${title}, ${repo.name} #${number}`,
  refreshed: (open: number) =>
    `List updated. ${open} open pull ${open === 1 ? "request" : "requests"}.`,
  changed: (title: string, state: string) => `${title}: ${state}.`,
  manyChanged: (n: number) => `${n} pull requests changed.`,
};
