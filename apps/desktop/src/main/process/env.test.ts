import { afterEach, describe, expect, it, vi } from "vitest";
import { childEnv } from "./env";
import { createNodeProcess } from "./node-process";

const parent = {
  PATH: "/parent/bin",
  HOME: "/Users/mrivera",
  LANG: "en_US.UTF-8",
  TMPDIR: "/tmp/one",
  SHELL: "/bin/zsh",
  VENDOR_API_KEY: "not-for-children",
};

describe("childEnv", () => {
  it("passes on only the allow-list, with the resolved PATH", () => {
    expect(childEnv(parent, ["/a", "/b"])).toEqual({
      PATH: "/a:/b",
      HOME: parent.HOME,
      LANG: parent.LANG,
      TMPDIR: parent.TMPDIR,
    });
  });

  it("leaves out what the app does not have itself", () => {
    expect(childEnv({}, ["/a"])).toEqual({ PATH: "/a" });
  });

  it("adds what the caller names", () => {
    expect(childEnv({}, ["/a"], { GH_CONFIG_DIR: "/profiles/work" })).toEqual({
      PATH: "/a",
      GH_CONFIG_DIR: "/profiles/work",
    });
  });
});

describe("a command that really runs", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  const createProcess = (shutdown = new AbortController()) =>
    createNodeProcess({
      userPath: () => Promise.resolve(["/usr/bin", "/bin"]),
      env: parent,
      shutdown: shutdown.signal,
      log: () => {},
    });

  it("never sees the app's own environment", async () => {
    vi.stubEnv("FOREMAN_TEST_LEAK", "leaked");
    const result = await createProcess().run({
      bin: "env",
      args: [],
      env: { GH_CONFIG_DIR: "/profiles/work" },
    });
    const stdout = result.status === "exited" ? result.stdout : "";
    const names = stdout
      .trim()
      .split("\n")
      .map((line) => line.split("=")[0]);
    expect(names.sort()).toEqual([
      "GH_CONFIG_DIR",
      "HOME",
      "LANG",
      "PATH",
      "TMPDIR",
    ]);
  });

  it("gets its input, and hands over each line of output", async () => {
    const lines: string[] = [];
    const result = await createProcess().run(
      { bin: "cat", args: [], stdin: "one\r\ntwo\u2028still two\nthree" },
      { onLine: (line, stream) => lines.push(`${stream} ${line}`) },
    );
    expect(result).toMatchObject({ status: "exited", exitCode: 0, stdout: "" });
    expect(lines).toEqual([
      "stdout one",
      "stdout two\u2028still two",
      "stdout three",
    ]);
  });

  it("reports how it failed, as a value", async () => {
    const process = createProcess();
    await expect(
      process.run({ bin: "sh", args: ["-c", "echo no >&2; exit 3"] }),
    ).resolves.toEqual({
      status: "exited",
      exitCode: 3,
      stdout: "",
      stderr: "no\n",
    });
    await expect(
      process.run({ bin: "env", args: [], cwd: "/does/not/exist" }),
    ).resolves.toEqual({ status: "failed", code: "ENOENT" });
  });

  it("stops with everything it started, by timeout, signal or shutdown", async () => {
    // The shell waits for its own child, which holds the output open.
    const spec = { bin: "sh", args: ["-c", "sleep 30 & wait"] };
    const cancel = new AbortController();
    const shutdown = new AbortController();
    const runs = [
      createProcess().run(spec, { timeoutMs: 50 }),
      createProcess().run(spec, { signal: cancel.signal }),
      createProcess(shutdown).run(spec),
    ];
    setTimeout(() => {
      cancel.abort();
      shutdown.abort();
    }, 50);
    await expect(Promise.all(runs)).resolves.toEqual([
      { status: "timedOut" },
      { status: "cancelled" },
      { status: "cancelled" },
    ]);
  });

  it("has ended only once a command that ignores the signal is killed", async () => {
    const shutdown = new AbortController();
    const process = createProcess(shutdown);
    let pid = 0;
    const script = "trap '' TERM; echo $$; while :; do sleep 0.1; done";
    const result = process.run(
      { bin: "sh", args: ["-c", script] },
      { onLine: (line) => (pid = Number(line)) },
    );
    await vi.waitFor(() => expect(pid).toBeGreaterThan(0));
    shutdown.abort();
    await process.ended();
    expect(() => globalThis.process.kill(pid, 0)).toThrow("ESRCH");
    await expect(result).resolves.toEqual({ status: "cancelled" });
  }, 15_000);
});
