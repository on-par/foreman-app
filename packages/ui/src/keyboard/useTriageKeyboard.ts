import type { NormalizedPR } from "@foreman-app/core";
import {
  type RefObject,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
} from "react";
import type { TriageViewProps } from "../triage";
import { type Intent, intentFor, type Place } from "./keymap";
import { strings } from "./strings";

export interface TriageKeyboardOptions
  extends Pick<
    TriageViewProps,
    "data" | "collapsedGroups" | "filters" | "onFiltersChange" | "onRefresh"
  > {
  onShowShortcuts: () => void;
  onToggleNav?: () => void;
  onToggleChat?: () => void;
  /** Pass it only while a drawer or modal is open. Esc then calls it. */
  onCloseLayer?: () => void;
}

export interface TriageKeyboard {
  /** Goes on an element around `TriageView`. */
  ref: RefObject<HTMLDivElement | null>;
  /**
   * The PR id of the row that has focus or an open menu. Call it when a refresh
   * arrives and give the result to core's `holdOrder`, so that row stays put.
   */
  pinnedId: () => string | null;
}

/**
 * Runs the triage shortcuts and makes the rows one tab stop, followed by those
 * controls of its row that have no shortcut, such as Approve. A row shortcut
 * presses the row's own control, so it always acts on the PR that has focus,
 * wherever a refresh has moved it, and does just what a click does.
 */
export function useTriageKeyboard(
  options: TriageKeyboardOptions,
): TriageKeyboard {
  const ref = useRef<HTMLDivElement>(null);
  /** Rows are keyed by PR id, so an element stays with its PR. */
  const prs = useRef(new Map<HTMLElement, NormalizedPR>());
  /** The row in the tab order, and whether it is pinned right now. */
  const stop = useRef({ id: "", index: 0, isPinned: false });

  const pinnedRow = () =>
    [...prs.current.keys()].find(
      (row) =>
        row.contains(document.activeElement) ||
        row.querySelector('[aria-expanded="true"]'),
    );
  const idOf = (row: HTMLElement | undefined) =>
    row && prs.current.get(row)?.id;

  /** Moves the tab stop to a row, or the nearest one if there is none there. */
  const setStop = (index: number) => {
    const rows = [...prs.current.keys()];
    const at = Math.max(0, Math.min(index, rows.length - 1));
    const current = rows[at];
    for (const row of rows) {
      row.tabIndex = row === current ? 0 : -1;
      const withoutShortcut =
        row === current ? actionsIn(row).slice(1, -1) : [];
      for (const control of row.querySelectorAll<HTMLElement>(
        "a, button, input",
      ))
        control.tabIndex = withoutShortcut.includes(control) ? 0 : -1;
    }
    stop.current.id = idOf(current) ?? "";
    stop.current.index = at;
    return current;
  };

  // After every render, since any of them can add, remove or move rows.
  useLayoutEffect(() => {
    const { data, collapsedGroups } = options;
    const shown =
      "view" in data
        ? data.view.groups
            .filter(({ name }) => !collapsedGroups.includes(name))
            .flatMap(({ visibleRows }) => visibleRows)
        : [];
    prs.current = new Map();
    rowsIn(ref.current).forEach((row, index) => {
      const pr = shown[index]?.pr;
      if (!pr) return;
      prs.current.set(row, pr);
      row.setAttribute("aria-label", strings.row(pr));
    });

    const index = shown.findIndex(({ pr }) => pr.id === stop.current.id);
    const row = setStop(index === -1 ? stop.current.index : index);
    // What had focus is gone: a button that has done its work, whose row takes
    // over, or a whole row, whose neighbour does.
    if (stop.current.isPinned && document.activeElement === document.body)
      row?.focus();
  });

  const onFocusIn = useEffectEvent(() => {
    const row = pinnedRow();
    stop.current.isPinned = row !== undefined;
    if (row) setStop([...prs.current.keys()].indexOf(row));
  });
  const onFocusOut = useEffectEvent(({ target, relatedTarget }: FocusEvent) => {
    if (relatedTarget) return;
    // Removing a focused row also fires this, in the middle of React's commit.
    // Wait until that is over, so the layout effect can still see the pin.
    queueMicrotask(() => {
      if (target instanceof Element && target.isConnected)
        stop.current.isPinned = pinnedRow() !== undefined;
    });
  });

  const runOnRow = (intent: Intent, target: Element): boolean => {
    const row = [...prs.current.keys()].find((item) => item.contains(target));
    if (!row) return false;
    // Enter on a focused link or button already presses it.
    if (intent === "primary" && target.closest("a, button")) return false;
    const press = (selector: string) =>
      row.querySelector<HTMLElement>(selector)?.click();
    const actions = actionsIn(row);
    switch (intent) {
      case "primary":
        if (actions.length > 1) actions[0]?.click();
        break;
      case "menu":
        // Not a click: after a mouse click, Primer keeps focus on the button.
        actions.at(-1)?.dispatchEvent(
          new KeyboardEvent("keydown", {
            key: "ArrowDown",
            code: "ArrowDown",
            bubbles: true,
            cancelable: true,
          }),
        );
        break;
      case "open":
        press(".fm-title");
        break;
      case "favorite":
        press(".fm-star");
        break;
      case "select":
        press(".fm-cell-select input");
        break;
    }
    return true;
  };

  const move = (by: 1 | -1, target: Element): boolean => {
    const rows = [...prs.current.keys()];
    const from = rows.findIndex((row) => row.contains(target));
    const to = from === -1 ? stop.current.index : from + by;
    rows[to]?.focus();
    return rows.length > 0;
  };

  /** Returns false when there was nothing to do, so the key stays native. */
  const run = (intent: Intent, target: Element, place: Place): boolean => {
    const { filters, onFiltersChange, onToggleNav, onToggleChat } = options;
    const call = (handler: (() => void) | undefined) => {
      handler?.();
      return handler !== undefined;
    };
    switch (intent) {
      case "down":
        return move(1, target);
      case "up":
        return move(-1, target);
      case "primary":
      case "open":
      case "menu":
      case "favorite":
      case "select":
        return runOnRow(intent, target);
      case "tabAll":
        return call(() => onFiltersChange({ tab: "all" }));
      case "tabMine":
        return call(() => onFiltersChange({ tab: "mine" }));
      case "tabReviewing":
        return call(() => onFiltersChange({ tab: "reviewing" }));
      case "tabFavorites":
        return call(() => onFiltersChange({ tab: "favorites" }));
      case "search": {
        const field = ref.current?.querySelector<HTMLInputElement>(
          'input[type="search"]',
        );
        field?.select();
        field?.focus();
        return field != null;
      }
      case "toggleNav":
        return call(onToggleNav);
      case "toggleChat":
        return call(onToggleChat);
      case "refresh":
        return call(options.onRefresh);
      case "help":
        return call(options.onShowShortcuts);
      case "dismiss":
        if (options.onCloseLayer) return call(options.onCloseLayer);
        if (place === "layer" || filters.search === "") return false;
        return call(() => onFiltersChange({ search: "" }));
    }
  };

  const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
    const { target } = event;
    if (
      event.defaultPrevented ||
      event.isComposing ||
      !(target instanceof Element)
    )
      return;
    const place = placeOf(target);
    const intent = intentFor(event, place);
    if (!intent) return;
    // Holding a key down moves on through the rows, but acts only once.
    if (event.repeat && intent !== "down" && intent !== "up") return;
    if (run(intent, target, place)) event.preventDefault();
  });

  useEffect(() => {
    const keyDown = (event: KeyboardEvent) => onKeyDown(event);
    const focusIn = () => onFocusIn();
    const focusOut = (event: FocusEvent) => onFocusOut(event);
    // Primer closes its menus and dialogs from `document` and then prevents the
    // default. On `window` this runs later, so one Esc never closes two things.
    window.addEventListener("keydown", keyDown);
    document.addEventListener("focusin", focusIn);
    document.addEventListener("focusout", focusOut);
    return () => {
      window.removeEventListener("keydown", keyDown);
      document.removeEventListener("focusin", focusIn);
      document.removeEventListener("focusout", focusOut);
    };
  }, []);

  return { ref, pinnedId: () => idOf(pinnedRow()) ?? null };
}

const rowsIn = (root: HTMLElement | null) => [
  ...(root?.querySelectorAll<HTMLElement>("li.fm-row") ?? []),
];

/** The main action first, unless the row has none, and the menu button last. */
const actionsIn = (row: HTMLElement) => [
  ...row.querySelectorAll<HTMLElement>(".fm-cell-actions :is(a, button)"),
];

function placeOf(target: Element): Place {
  if (
    document.querySelector('[aria-modal="true"]') ||
    target.closest(
      // The last one is a menu opened with the mouse: focus is on its button.
      '[role="menu"], [role="dialog"], [role="alertdialog"], [aria-haspopup][aria-expanded="true"]',
    )
  )
    return "layer";
  return target.closest(
    'input:not([type="checkbox"], [type="radio"], [type="button"]), textarea, select, [role="textbox"], [contenteditable]:not([contenteditable="false"])',
  )
    ? "field"
    : "page";
}
