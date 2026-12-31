import { join } from "node:path";
import { pathToFileURL } from "node:url";
import {
  app,
  BrowserWindow,
  ipcMain,
  session,
  shell,
  type WebContents,
} from "electron";
import { createIpcHandler } from "./ipc";
import { errorCode, log } from "../shared/log";
import { isAllowedExternalUrl, isSameDocument } from "./urls";

const rendererUrl =
  (!app.isPackaged && process.env.ELECTRON_RENDERER_URL) ||
  pathToFileURL(join(import.meta.dirname, "../renderer/index.html")).href;

/** Opens the app on made-up data. The e2e tests use it, and a packaged app ignores it. */
const startHash =
  !app.isPackaged && process.env.FOREMAN_FIXTURE_MODE === "1"
    ? "#/fixtures"
    : "";

const isRendererUrl = (url: string) => isSameDocument(url, rendererUrl);

/** Our own page may write text to the clipboard, for Copy link. Nothing else. */
const isAllowedPermission = (contents: WebContents | null, name: string) =>
  name === "clipboard-sanitized-write" &&
  contents !== null &&
  isRendererUrl(contents.getURL());

function exitOnFatal(id: string) {
  return (error: unknown) => {
    log("error", id, errorCode(error));
    app.exit(1);
  };
}

function openInBrowser(url: string) {
  if (!isAllowedExternalUrl(url)) {
    log("warn", "browser.open", "URL_NOT_ALLOWED");
    return;
  }
  shell.openExternal(url).catch((error: unknown) => {
    log("warn", "browser.open", errorCode(error));
  });
}

function createWindow() {
  const window = new BrowserWindow({
    width: 1280,
    height: 800,
    webPreferences: {
      preload: join(import.meta.dirname, "../preload/index.cjs"),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
    },
  });
  // Also rejects when the window closes before the page has loaded.
  window.loadURL(rendererUrl + startHash).catch((error: unknown) => {
    log("warn", "window.load", errorCode(error));
  });
}

process.on("uncaughtException", exitOnFatal("main.uncaughtException"));
process.on("unhandledRejection", exitOnFatal("main.unhandledRejection"));

app.on("web-contents-created", (_event, contents) => {
  contents.on("will-navigate", (event) => {
    if (isRendererUrl(event.url)) return;
    event.preventDefault();
    openInBrowser(event.url);
  });
  contents.setWindowOpenHandler(({ url }) => {
    openInBrowser(url);
    return { action: "deny" };
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});

void app.whenReady().then(() => {
  session.defaultSession.setPermissionCheckHandler(isAllowedPermission);
  session.defaultSession.setPermissionRequestHandler(
    (contents, permission, callback) => {
      const isAllowed = isAllowedPermission(contents, permission);
      if (!isAllowed) log("warn", `permission.${permission}`, "DENIED");
      callback(isAllowed);
    },
  );
  ipcMain.handle(
    "app:getVersion",
    createIpcHandler(
      "app:getVersion",
      isRendererUrl,
      () => app.getVersion(),
      log,
    ),
  );
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
  createWindow();
});
