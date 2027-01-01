import { describe, expect, it } from "vitest";
import { createIpcHandler, createSend } from "./ipc";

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

describe("log:write", () => {
  function setupLog() {
    const written: unknown[] = [];
    const handler = createIpcHandler(
      "log:write",
      () => true,
      (...line) => {
        written.push(line);
      },
      () => {},
    );
    return { handler, written };
  }

  it("passes on a line made of an id and a code", async () => {
    const { handler, written } = setupLog();
    await handler(ours, "warn", "ipc.app:getVersion", "E-ACCES_1");
    expect(written).toEqual([["warn", "ipc.app:getVersion", "E-ACCES_1"]]);
  });

  it.each([
    ["a level that does not exist", ["info", "app.version", "EACCES"]],
    ["a sentence as the code", ["warn", "app.version", "Bad token abc"]],
    ["a second line in the code", ["warn", "app.version", "E\nerror x y"]],
    ["a line break at the end", ["warn", "app.version", "EACCES\n"]],
    ["a path as the id", ["warn", "/Users/mrivera", "EACCES"]],
    ["an empty id", ["warn", "", "EACCES"]],
    ["a code that is too long", ["warn", "app.version", "E".repeat(81)]],
    ["a missing code", ["warn", "app.version"]],
  ])("refuses %s", async (_name, args) => {
    const { handler, written } = setupLog();
    await expect(handler(ours, ...args)).rejects.toThrow("INVALID_ARGS");
    expect(written).toEqual([]);
  });
});

describe("createSend", () => {
  it("delivers an event that matches the contract, and nothing else", () => {
    const delivered: unknown[] = [];
    const lines: string[] = [];
    const send = createSend(
      (event, payload) => delivered.push([event, payload]),
      (level, id, code) => lines.push(`${level} ${id} ${code}`),
    );
    const status = { cloudRuns: "locked", connected: false } as const;
    send("cloud:changed", { ...status, extra: "dropped" } as typeof status);
    send("cloud:changed", { cloudRuns: "locked" } as typeof status);
    expect(delivered).toEqual([["cloud:changed", status]]);
    expect(lines).toEqual(["error ipc.cloud:changed INVALID_PAYLOAD"]);
  });
});
