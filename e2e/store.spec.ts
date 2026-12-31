import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  type ElectronApplication,
  expect,
  type Page,
  test as base,
} from "@playwright/test";
/** A stand-in `gh` whose config dir holds only the name of who signed in. */
const fakeGh = `#!/bin/sh
login="$GH_CONFIG_DIR/login"
case "$1 $2" in
  "--version ") echo "gh version 2.108.0 (2026-12-16)" ;;
  "auth status")
    if [ -f "$login" ]; then
      echo "{\\"hosts\\":{\\"github.com\\":[{\\"state\\":\\"success\\",\\"active\\":true,\\"login\\":\\"$(cat "$login")\\"}]}}"
    else
      echo '{"hosts":{}}'
    fi ;;
  "api user") cat "$login" ;;
  "auth login")
    echo "! One-time code (AB12-CD34) copied to clipboard" >&2
    echo "Open this URL to continue in your web browser: https://github.com/login/device" >&2
    while [ ! -f "$HOME/approved" ]; do sleep 0.1; done
    cat "$HOME/approved" > "$login" ;;
  *) exit 1 ;;
esac
`;

/** Prints only the system's PATH, so the tests never find the real `gh`. */
const fakeShell = `#!/bin/sh
PATH=/usr/bin:/bin
export PATH
eval "$2"
`;

function script(path: string, text: string) {
  writeFileSync(path, text);
  chmodSync(path, 0o755);
}

interface Host {
  /** The user's home directory, where `gh` keeps its own login. */
  home: string;
  /** Opens the app, each time on the same data. */
  launch: () => Promise<{ app: ElectronApplication; page: Page }>;
}

const test = base.extend<{ host: Host }>({
  host: async ({ playwright }, use) => {
    // Each launch writes a whole browser profile, which a slow disk makes slow.
    const root = mkdtempSync(join(tmpdir(), "foreman-e2e-"));
    const home = join(root, "home");
    mkdirSync(join(home, "bin"), { recursive: true });
    script(join(home, "shell"), fakeShell);
    const running = new Set<ElectronApplication>();
    const launch = async () => {
      const app = await playwright._electron.launch({
        args: ["apps/desktop", `--user-data-dir=${join(root, "user-data")}`],
        env: {
          PATH: process.env.PATH ?? "",
          HOME: home,
          SHELL: join(home, "shell"),
          FOREMAN_BIN_DIR: join(home, "bin"),
        },
      });
      running.add(app);
      app.on("close", () => running.delete(app));
      return { app, page: await app.firstWindow() };
    };
    await use({ home, launch });
    for (const app of running) await app.close();
    rmSync(root, { recursive: true, force: true, maxRetries: 3 });
  },
});

/** Calls the main process the way the page does. */
const invoke = (page: Page, ...call: unknown[]): Promise<unknown> =>
  page.evaluate((args) => {
    const api = Reflect.get(window, "foreman") as {
      invoke: (...args: unknown[]) => Promise<unknown>;
    };
    return api.invoke(...args);
  }, call);

const installGh = (home: string) => script(join(home, "bin", "gh"), fakeGh);
function signInToGh(home: string, login: string) {
  const dir = join(home, ".config", "gh");
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "login"), login);
}
const chip = (page: Page, login: string) =>
  page.getByRole("button", { name: `GitHub account: ${login} Signed in` });
const profiles = (page: Page) =>
  invoke(page, "profiles:list") as Promise<{ id: string }[]>;
const uiState = (page: Page, id: string) => invoke(page, "uiState:get", id);

test("favorites, mutes and collapsed groups survive a restart, for each profile", async ({
  host: { home, launch },
}) => {
  installGh(home);
  signInToGh(home, "mrivera");
  const first = await launch();
  await first.page
    .getByRole("button", { name: "Use my existing gh login" })
    .click();
  await expect(chip(first.page, "mrivera")).toBeVisible();
  const [adopted] = await profiles(first.page);
  const id = adopted?.id ?? "";
  const saved = {
    favorites: ["tallgrass/ledger-web#214"],
    mutes: { "tallgrass/ledger-web#209": "2026-10-01T00:00:00Z" },
    collapsedGroups: ["quiet"],
  };
  await invoke(first.page, "uiState:set", id, saved);
  const created = (await invoke(first.page, "profiles:create", {
    github: "connect",
  })) as { value: { profileId: string } };
  const other = created.value.profileId;
  await first.app.close();

  const second = await launch();
  await expect(chip(second.page, "mrivera")).toBeVisible();
  expect(await uiState(second.page, id)).toMatchObject(saved);
  expect(await uiState(second.page, other)).toMatchObject({
    favorites: [],
    mutes: {},
    collapsedGroups: [],
  });
});

test("connects with a one-time code, switches, and reconnects", async ({
  host: { home, launch },
}) => {
  installGh(home);
  signInToGh(home, "mrivera");
  const { page } = await launch();
  await page.getByRole("button", { name: "Use my existing gh login" }).click();
  await chip(page, "mrivera").click();
  await page.getByRole("menuitem", { name: "Add GitHub account" }).click();
  await page.getByRole("button", { name: "Connect", exact: true }).click();
  await expect(page.getByText("AB12-CD34")).toBeVisible();
  await expect(page.getByText("https://github.com/login/device")).toBeVisible();

  // Giving up leaves no half-made account behind.
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect.poll(async () => (await profiles(page)).length).toBe(1);

  await page.getByRole("button", { name: "Connect", exact: true }).click();
  await expect(page.getByText("AB12-CD34")).toBeVisible();
  writeFileSync(join(home, "approved"), "mrivera-dev");
  await expect(chip(page, "mrivera-dev")).toBeVisible();
  await expect(
    page.getByRole("region", { name: "Pull request triage" }),
  ).toBeVisible();
  expect(existsSync(join(home, ".config", "gh", "login"))).toBe(true);

  await chip(page, "mrivera-dev").click();
  await page.getByRole("menuitemradio", { name: /^mrivera\b(?!-)/ }).click();
  await expect(chip(page, "mrivera")).toBeVisible();

  // The user signs out in a terminal, and the next check finds out.
  writeFileSync(join(home, "approved"), "mrivera");
  rmSync(join(home, ".config", "gh", "login"));
  await profiles(page);
  const reconnect = page.getByRole("button", { name: "Reconnect GitHub" });
  await expect(reconnect).toHaveCount(1);
  await reconnect.click();
  await expect(
    page.getByRole("region", { name: "Pull request triage" }),
  ).toBeVisible();
});

test("shows how to install a missing gh, then finds it", async ({
  host: { home, launch },
}) => {
  const { page } = await launch();
  await expect(page.getByText("brew install gh")).toBeVisible();
  await expect(page.getByRole("link", { name: "Docs" })).toBeVisible();
  installGh(home);
  await page.getByRole("button", { name: "Check again" }).click();
  await expect(
    page.getByRole("button", { name: "Use my existing gh login" }),
  ).toBeVisible();
});
