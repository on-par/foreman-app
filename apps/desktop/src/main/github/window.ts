import { platform } from "node:process";
import type { SchedulerEvent } from "@foreman-app/core";
import { app, BrowserWindow } from "electron";

export type WindowState = Extract<
  SchedulerEvent,
  { type: "windowChanged" }
>["window"];

/** What the user sees of the app right now. */
export function windowState(): WindowState {
  if (BrowserWindow.getFocusedWindow()) return "focused";
  const isAppHidden = platform === "darwin" && app.isHidden();
  const isAnyShown = BrowserWindow.getAllWindows().some(
    (window) => window.isVisible() && !window.isMinimized(),
  );
  return isAnyShown && !isAppHidden ? "blurred" : "hidden";
}

/** Calls `onChange` whenever `windowState` may have changed. */
export function watchWindows(onChange: () => void): void {
  app.on("browser-window-focus", onChange);
  app.on("browser-window-blur", onChange);
  // Hiding the whole app does not always tell its windows.
  app.on("did-become-active", onChange);
  app.on("did-resign-active", onChange);
  app.on("browser-window-created", (_event, window) => {
    window.on("show", onChange);
    window.on("hide", onChange);
    window.on("minimize", onChange);
    window.on("restore", onChange);
    window.on("closed", onChange);
  });
}
