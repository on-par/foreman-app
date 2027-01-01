import { chmod, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createNodeProcess } from "./node-process";
import { createUserPath, fallbackPath, testBinDir } from "./path";

let dir: string;
let lines: string[];
const log = (level: string, id: string, code: string) => {
  lines.push(`${level} ${id} ${code}`);
};

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "foreman-path-"));
  lines = [];
});
afterEach(async () => {
  await rm(dir, { recursive: true });
});

async function script(name: string, body: string) {
  const file = join(dir, name);
  await writeFile(file, `#!/bin/sh\n${body}\n`);
  await chmod(file, 0o755);
  return file;
}

/** A login shell whose startup files print a greeting and set the PATH. */
const shell = (path: string) =>
  script("shell", `echo "Welcome /not/this"\nPATH="${path}" /bin/sh -c "$2"`);

describe("createUserPath", () => {
  it("asks the login shell, whatever its startup files print", async () => {
    const SHELL = await shell(
      "/opt/tools/bin:relative:/usr/bin:/opt/tools/bin",
    );
    const userPath = createUserPath({ env: { SHELL }, binDir: null, log });
    const path = await userPath();
    expect(path.slice(0, 2)).toEqual(["/opt/tools/bin", "/usr/bin"]);
    expect(path).not.toContain("relative");
    // Where a tool goes that the user installs while the app runs.
    expect(path).toContain("/opt/homebrew/bin");
    expect(lines).toEqual([]);
  });

  it.each([
    ["is missing", () => Promise.resolve("/does/not/exist")],
    ["prints no PATH", () => script("shell", "exit 1")],
  ])(
    "falls back to the usual places when the shell %s",
    async (_name, make) => {
      const env = { SHELL: await make(), HOME: "/Users/mrivera" };
      const path = await createUserPath({ env, binDir: null, log })();
      expect(path).toEqual(fallbackPath(env.HOME));
      expect(path[0]).toBe("/opt/homebrew/bin");
      expect(lines).toContain("warn path.shell USING_FALLBACK");
    },
  );

  it("searches the test commands first, but never in a packaged app", async () => {
    const env = { SHELL: await shell("/usr/bin"), FOREMAN_BIN_DIR: dir };
    const path = (isPackaged: boolean) =>
      createUserPath({ env, binDir: testBinDir(isPackaged, env), log })();
    expect((await path(false)).slice(0, 2)).toEqual([dir, "/usr/bin"]);
    expect((await path(true))[0]).toBe("/usr/bin");
    expect(await path(true)).not.toContain(dir);
  });
});

describe("finding a command", () => {
  const createProcess = (path: string[]) =>
    createNodeProcess({
      userPath: () => Promise.resolve(path),
      env: {},
      shutdown: new AbortController().signal,
      log,
    });

  it("runs the first one on the PATH", async () => {
    await script("gh", "echo ours");
    const result = await createProcess(["/does/not/exist", dir]).run({
      bin: "gh",
      args: [],
    });
    expect(result).toMatchObject({ status: "exited", stdout: "ours\n" });
  });

  it("answers notInstalled when it is not there or cannot run", async () => {
    await writeFile(join(dir, "notes"), "not a program");
    const process = createProcess([dir]);
    for (const bin of ["missing", "notes"])
      await expect(process.run({ bin, args: [] })).resolves.toEqual({
        status: "notInstalled",
      });
    expect(lines).toContain("debug process.missing NOT_INSTALLED");
  });
});
