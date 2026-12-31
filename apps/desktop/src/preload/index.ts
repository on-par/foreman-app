import { contextBridge, ipcRenderer } from "electron";
import type { Args, Channel, ForemanApi, Result } from "../shared/ipc";

function invoke<C extends Channel>(
  channel: C,
  ...args: Args<C>
): Promise<Result<C>> {
  return ipcRenderer.invoke(channel, ...args) as Promise<Result<C>>;
}

const api: ForemanApi = {
  getVersion: () => invoke("app:getVersion"),
};

contextBridge.exposeInMainWorld("foreman", api);
