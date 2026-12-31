export type Intent =
  | "down"
  | "up"
  | "primary"
  | "open"
  | "menu"
  | "favorite"
  | "select"
  | "tabAll"
  | "tabMine"
  | "tabReviewing"
  | "tabFavorites"
  | "search"
  | "toggleNav"
  | "toggleChat"
  | "refresh"
  | "dismiss"
  | "help";

/** `KeyboardEvent.key` to intent, in the order the shortcut list shows. */
export const keymap: ReadonlyMap<string, Intent> = new Map([
  ["j", "down"],
  ["k", "up"],
  ["Enter", "primary"],
  ["o", "open"],
  [".", "menu"],
  ["f", "favorite"],
  ["x", "select"],
  ["1", "tabAll"],
  ["2", "tabMine"],
  ["3", "tabReviewing"],
  ["4", "tabFavorites"],
  ["/", "search"],
  ["[", "toggleNav"],
  ["c", "toggleChat"],
  ["r", "refresh"],
  ["Escape", "dismiss"],
  ["?", "help"],
]);

/** The key that runs an intent, as `KeyboardEvent.key`. */
export const keyFor = (intent: Intent) =>
  [...keymap].find(([, item]) => item === intent)?.[0];

/** What has focus: a text field, an open menu or dialog, or anything else. */
export type Place = "field" | "layer" | "page";

export type KeyPress = Pick<
  KeyboardEvent,
  "key" | "ctrlKey" | "metaKey" | "altKey"
>;

/** Only Esc works in a field or a layer. Combinations belong to the system. */
export function intentFor(press: KeyPress, place: Place): Intent | undefined {
  if (press.ctrlKey || press.metaKey || press.altKey) return undefined;
  const intent = keymap.get(press.key);
  return place === "page" || intent === "dismiss" ? intent : undefined;
}
