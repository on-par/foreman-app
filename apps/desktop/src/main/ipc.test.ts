import { describe, expect, it } from "vitest";
import { createIpcHandler } from "./ipc";

const ours = { senderFrame: { url: "file:///app/index.html" } };

function setup(run: () => string = () => "1.2.3") {
  const lines: string[] = [];
  const handler = createIpcHandler(
    "app:getVersion",
    (url) => url === ours.senderFrame.url,
    run,
    (level, id, code) => lines.push(`${level} ${id} ${code}`),
  );
  return { handler, lines };
}

describe("createIpcHandler", () => {
  it("answers a valid call from our own page", async () => {
    const { handler, lines } = setup();
    await expect(handler(ours)).resolves.toBe("1.2.3");
    expect(lines).toEqual([]);
  });

  it.each([
    ["another page", { senderFrame: { url: "https://example.com/" } }],
    ["a frame that is gone", { senderFrame: null }],
  ])("refuses %s", async (_name, event) => {
    const { handler, lines } = setup();
    await expect(handler(event)).rejects.toThrow("UNTRUSTED_SENDER");
    expect(lines).toEqual(["warn ipc.app:getVersion UNTRUSTED_SENDER"]);
  });

  it("refuses arguments outside the contract", async () => {
    const { handler, lines } = setup();
    await expect(handler(ours, "extra")).rejects.toThrow("INVALID_ARGS");
    expect(lines).toEqual(["warn ipc.app:getVersion INVALID_ARGS"]);
  });

  it("reports a failure by code, without the message", async () => {
    const { handler, lines } = setup(() => {
      throw Object.assign(new Error("private detail"), { code: "EACCES" });
    });
    await expect(handler(ours)).rejects.toThrow(/^app:getVersion: EACCES$/);
    expect(lines).toEqual(["warn ipc.app:getVersion EACCES"]);
  });
});
