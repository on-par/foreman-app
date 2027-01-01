import { contextBridge, ipcRenderer } from "electron";
import type {
  Channel,
  EventName,
  EventPayload,
  ForemanApi,
  Result,
} from "../shared/ipc";

// Lists of names, because a sandboxed preload script cannot load the schemas.
// The types fail to compile when a name is missing.
const channels: Record<Channel, true> = {
  "app:getVersion": true,
  "log:write": true,
  "env:detect": true,
  "profiles:list": true,
  "profiles:create": true,
  "profiles:setActive": true,
  "profiles:remove": true,
  "profiles:connectGitHub": true,
  "profiles:cancelConnect": true,
  "uiState:get": true,
  "uiState:set": true,
  "triage:get": true,
  "triage:refresh": true,
  "triage:setAutoRefresh": true,
  "checks:list": true,
  "checks:runs": true,
  "issues:list": true,
  "issues:get": true,
  "issues:repositories": true,
  "actions:request": true,
  "actions:confirm": true,
  "actions:cancel": true,
  "jobs:list": true,
  "jobs:events": true,
  "jobs:cancel": true,
  "jobs:markRead": true,
  "cloud:status": true,
  "cloud:connect": true,
  "cloud:disconnect": true,
  "cloud:repositories": true,
  "cloud:queue": true,
  "cloud:runs": true,
};
const events: Record<EventName, true> = {
  "profiles:changed": true,
  "profiles:deviceCode": true,
  "triage:changed": true,
  "jobs:changed": true,
  "cloud:changed": true,
};

const api: ForemanApi = {
  invoke: <C extends Channel>(channel: C, ...args: unknown[]) =>
    Object.hasOwn(channels, channel)
      ? (ipcRenderer.invoke(channel, ...args) as Promise<Result<C>>)
      : Promise.reject(new Error("UNKNOWN_CHANNEL")),
  on: <E extends EventName>(
    event: E,
    callback: (payload: EventPayload<E>) => void,
  ) => {
    if (!Object.hasOwn(events, event)) throw new Error("UNKNOWN_EVENT");
    // The IPC event itself stays here: it would hand the page `ipcRenderer`.
    const listener = (_event: unknown, payload: EventPayload<E>) => {
      callback(payload);
    };
    ipcRenderer.on(event, listener);
    return () => {
      ipcRenderer.off(event, listener);
    };
  },
};

contextBridge.exposeInMainWorld("foreman", api);
