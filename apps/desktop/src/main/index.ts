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
import type { Channel } from "../shared/ipc";
import { addLogSink, errorCode, log } from "../shared/log";
import { compose } from "./compose";
import { createIpcHandler, createSend } from "./ipc";
import { createLogFile } from "./log-file";
import { createNodeProcess } from "./process/node-process";
import { createUserPath, testBinDir } from "./process/path";
import { isAllowedExternalUrl, isSameDocument } from "./urls";

const rendererUrl =
  (!app.isPackaged && process.env.ELECTRON_RENDERER_URL) ||
  pathToFileURL(join(import.meta.dirname, "../renderer/index.html")).href;

/** Opens the app on made-up data. The e2e tests use it, and a packaged app ignores it. */
const startHash =
  !app.isPackaged && process.env.FOREMAN_FIXTURE_MODE === "1"
    ? "#/fixtures"
    : "";

addLogSink(createLogFile(join(app.getPath("logs"), "main.log")));

/** Ends every command the app started, when the app itself ends. */
const shutdown = new AbortController();
const userPath = createUserPath({
  env: process.env,
  binDir: testBinDir(app.isPackaged, process.env),
  log,
});
const commands = createNodeProcess({
  userPath,
  env: process.env,
  shutdown: shutdown.signal,
  log,
});

const isRendererUrl = (url: string) => isSameDocument(url, rendererUrl);

/** Our own page may write text to the clipboard, for Copy link. Nothing else. */
const isAllowedPermission = (contents: WebContents | null, name: string) =>
  name === "clipboard-sanitized-write" &&
  contents !== null &&
  isRendererUrl(contents.getURL());

function exitOnFatal(id: string) {
  return (error: unknown) => {
    log("error", id, errorCode(error));
    shutdown.abort();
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

app.on("will-quit", (event) => {
  if (shutdown.signal.aborted) return;
  // Stay until they have ended, because one that ignores the first signal is
  // killed a few seconds later.
  event.preventDefault();
  shutdown.abort();
  // Not at once: Electron ignores a quit from within this event.
  void commands.ended().finally(() => setImmediate(() => app.quit()));
});

function registerIpc() {
  const handlers = compose(
    {
      log,
      process: commands,
      dataDir: app.getPath("userData"),
      send: createSend((event, payload) => {
        for (const window of BrowserWindow.getAllWindows())
          window.webContents.send(event, payload);
      }, log),
    },
    app.getVersion(),
  );
  const handle = <C extends Channel>(channel: C) => {
    ipcMain.handle(
      channel,
      createIpcHandler(channel, isRendererUrl, handlers[channel], log),
    );
  };
  (Object.keys(handlers) as Channel[]).forEach(handle);
}

function start() {
  session.defaultSession.setPermissionCheckHandler(isAllowedPermission);
  session.defaultSession.setPermissionRequestHandler(
    (contents, permission, callback) => {
      const isAllowed = isAllowedPermission(contents, permission);
      if (!isAllowed) log("warn", `permission.${permission}`, "DENIED");
      callback(isAllowed);
    },
  );
  registerIpc();
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
  app.on("second-instance", () => {
    const [window] = BrowserWindow.getAllWindows();
    if (!window) {
      createWindow();
      return;
    }
    if (window.isMinimized()) window.restore();
    window.focus();
  });
  createWindow();
}

// A second app on the same data would take over the first one's jobs and
// delete their workspaces.
if (app.requestSingleInstanceLock()) void app.whenReady().then(start);
else app.quit();
