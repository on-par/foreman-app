import { z } from "zod";

/** Every IPC channel with its argument tuple and result. */
export const ipcContract = {
  "app:getVersion": { args: z.tuple([]), result: z.string().min(1) },
};

export type Channel = keyof typeof ipcContract;
export type Args<C extends Channel> = z.infer<(typeof ipcContract)[C]["args"]>;
export type Result<C extends Channel> = z.infer<
  (typeof ipcContract)[C]["result"]
>;

/** What the preload script exposes as `window.foreman`. */
export interface ForemanApi {
  getVersion(): Promise<Result<"app:getVersion">>;
}
