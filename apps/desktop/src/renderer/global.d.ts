import type { ForemanApi } from "../shared/ipc";

declare global {
  interface Window {
    foreman: ForemanApi;
  }
}
