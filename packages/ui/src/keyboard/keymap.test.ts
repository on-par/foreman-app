import { describe, expect, it } from "vitest";
import { intentFor, type KeyPress } from "./keymap";

const press = (key: string, held: Partial<KeyPress> = {}): KeyPress => ({
  key,
  ctrlKey: false,
  metaKey: false,
  altKey: false,
  ...held,
});

describe("intentFor", () => {
  it.each([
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
  ])("maps %s to %s", (key, intent) => {
    expect(intentFor(press(key), "page")).toBe(intent);
  });

  it.each(["m", "q", "h"])("has no shortcut on %s", (key) => {
    expect(intentFor(press(key), "page")).toBeUndefined();
  });

  it.each(["ctrlKey", "metaKey", "altKey"] as const)(
    "leaves combinations with %s to the system",
    (modifier) => {
      expect(
        intentFor(press("r", { [modifier]: true }), "page"),
      ).toBeUndefined();
    },
  );

  it.each(["field", "layer"] as const)("allows only Esc in a %s", (place) => {
    expect(intentFor(press("j"), place)).toBeUndefined();
    expect(intentFor(press("Enter"), place)).toBeUndefined();
    expect(intentFor(press("Escape"), place)).toBe("dismiss");
  });
});
