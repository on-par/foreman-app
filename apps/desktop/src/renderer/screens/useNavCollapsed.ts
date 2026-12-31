import type { Log } from "@foreman-app/core";
import { useState } from "react";
import { errorCode, log } from "../../shared/log";

const KEY = "foreman.navCollapsed";

/** Collapsed until the user says otherwise, and when storage does not work. */
export function readNavCollapsed(storage: () => Storage, log: Log): boolean {
  try {
    return storage().getItem(KEY) !== "false";
  } catch (error) {
    log("warn", "nav.read", errorCode(error));
    return true;
  }
}

export function writeNavCollapsed(
  storage: () => Storage,
  log: Log,
  collapsed: boolean,
): void {
  try {
    storage().setItem(KEY, String(collapsed));
  } catch (error) {
    log("warn", "nav.write", errorCode(error));
  }
}

/** Reading `localStorage` itself can throw, so it happens inside the `try`. */
const local = () => localStorage;

/** The side nav's state, remembered across launches. */
export function useNavCollapsed() {
  const [collapsed, setCollapsed] = useState(() =>
    readNavCollapsed(local, log),
  );
  const toggle = () => {
    writeNavCollapsed(local, log, !collapsed);
    setCollapsed(!collapsed);
  };
  return [collapsed, toggle] as const;
}
