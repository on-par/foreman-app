import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import {
  type ElectronApplication,
  expect,
  type Page,
  test as base,
} from "@playwright/test";

/** Prints only the system's PATH, so the tests never find the user's tools. */
const fakeShell = `#!/bin/sh
PATH=/usr/bin:/bin
export PATH
eval "$2"
`;

interface Host {
  /** Turns a switch of `fake-bin/gh` on, or off again. */
  set: (name: string, value: string | null) => void;
  /** Opens the app, each time on the same data. */
  launch: () => Promise<{ app: ElectronApplication; page: Page }>;
}

/** The built app on a fake `gh`, which answers like GitHub does. */
const test = base.extend<{ host: Host }>({
  host: async ({ playwright }, use) => {
    const root = mkdtempSync(join(tmpdir(), "foreman-e2e-live-"));
    const home = join(root, "home");
    mkdirSync(home);
    writeFileSync(join(home, "shell"), fakeShell, { mode: 0o755 });
    const running = new Set<ElectronApplication>();
    const errors: string[] = [];
    const launch = async () => {
      const app = await playwright._electron.launch({
        args: ["apps/desktop", `--user-data-dir=${join(root, "user-data")}`],
        env: {
          PATH: process.env.PATH ?? "",
          HOME: home,
          SHELL: join(home, "shell"),
          FOREMAN_BIN_DIR: resolve("e2e/fake-bin"),
        },
      });
      running.add(app);
      app.on("close", () => running.delete(app));
      app.context().on("weberror", (error) => {
        errors.push(error.error().message);
      });
      return { app, page: await app.firstWindow() };
    };
    const set: Host["set"] = (name, value) => {
      if (value === null) rmSync(join(home, name));
      else writeFileSync(join(home, name), value);
    };
    await use({ launch, set });
    for (const app of running) await app.close();
    rmSync(root, { recursive: true, force: true, maxRetries: 3 });
    expect(errors, "renderer errors").toEqual([]);
  },
});

const titles = (page: Page, group: string) =>
  page.getByRole("region", { name: group }).locator(".fm-title");
const row = (page: Page, title: string) =>
  page.locator("li.fm-row", { hasText: title });
const stat = (page: Page, name: string) =>
  page.getByRole("region", { name: "Open PRs" }).getByRole("button", { name });
const refresh = (page: Page) =>
  page.getByRole("button", { name: "Refresh", exact: true });
const autoUpdate = (page: Page) =>
  page.getByRole("button", { name: "Auto update my PRs" });
const adopt = (page: Page) =>
  page.getByRole("button", { name: "Use my existing gh login" }).click();

/** A refresh that the user did not click for, like one by the timer. */
const refreshBehind = (page: Page) =>
  page.evaluate(async () => {
    const api = Reflect.get(window, "foreman") as {
      invoke: (channel: string) => Promise<unknown>;
    };
    await api.invoke("triage:refresh");
  });

test("shows GitHub's pull requests in their groups, with checks and issues", async ({
  host,
}) => {
  const { page } = await host.launch();
  await adopt(page);
  await expect(titles(page, "Broken")).toHaveText([
    "Fix rounding in report totals",
  ]);
  await expect(titles(page, "Needs your attention")).toHaveText([
    "Page through long account lists",
    "Add an audit log to exports",
  ]);
  await expect(titles(page, "Nothing for you right now")).toHaveText([
    "Cache the region table",
  ]);
  await expect(row(page, "Fix rounding")).toContainText("checks failing");
  await expect(row(page, "Add an audit log")).toContainText("ready to merge");
  await expect(stat(page, "All open")).toHaveText("All open4");
  await expect(stat(page, "Ready to merge")).toHaveText("Ready to merge1");

  await row(page, "Fix rounding")
    .getByRole("button", { name: /^More actions/ })
    .click();
  await page.getByRole("menuitem", { name: /checks/i }).click();
  const checks = page.getByRole("dialog");
  await expect(checks).toContainText("build");
  await expect(checks).toContainText("coverage");
  await page.keyboard.press("Escape");

  await page.getByRole("button", { name: "Issues" }).last().click();
  await page.getByRole("button", { name: /^CSV import drops rows/ }).click();
  await expect(page.getByRole("dialog")).toContainText("are skipped");
  await page.keyboard.press("Escape");
  // A repo without a pull request can be chosen too.
  await page
    .getByRole("region", { name: "Issues" })
    .getByRole("button", { name: /tallgrass\/ledger-web/ })
    .click();
  await expect(
    page.getByRole("menuitemradio", { name: "tallgrass/ledger-docs" }),
  ).toBeVisible();
});

test("a new list arrives by itself and disturbs nothing", async ({ host }) => {
  const { page } = await host.launch();
  await adopt(page);
  const search = page.getByRole("searchbox");
  await search.fill("change-1");
  const select = page.getByRole("checkbox", { name: /^Select Fix rounding/ });
  await select.check();
  await row(page, "Fix rounding")
    .getByRole("button", { name: /^More actions/ })
    .click();
  await page.getByRole("menuitem", { name: /checks/i }).click();
  await expect(page.getByRole("dialog")).toBeVisible();

  host.set("fixed", "");
  await refreshBehind(page);
  await expect(row(page, "Fix rounding")).not.toContainText("checks failing");
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(select).toBeChecked();
  await expect(search).toHaveValue("change-1");
  await expect(page.locator("li.fm-row")).toHaveCount(1);
});

test("a rate limit keeps the list and stops Refresh", async ({ host }) => {
  const { page } = await host.launch();
  await adopt(page);
  await expect(titles(page, "Broken")).toHaveCount(1);
  host.set("rate-limited", "120");
  await refresh(page).click();
  const banner = page.getByRole("region", {
    name: "GitHub is limiting requests.",
  });
  await expect(banner).toContainText(/Trying again in (2:00|1:\d\d)\./);
  await expect(refresh(page)).toBeDisabled();
  await expect(titles(page, "Broken")).toHaveCount(1);
});

test("a restart shows the last list, its age and the favorites at once", async ({
  host,
}) => {
  const first = await host.launch();
  await adopt(first.page);
  await row(first.page, "Cache the region table")
    .getByRole("button", { name: /^Favorite/ })
    .click();
  await autoUpdate(first.page).click();
  await expect(autoUpdate(first.page)).toHaveAttribute("aria-pressed", "false");
  await first.app.close();

  host.set("slow", "");
  const { page } = await host.launch();
  await expect(titles(page, "Broken")).toHaveCount(1);
  await expect(
    page.getByText(/^Updated 1m ago · .* · Refreshing…$/),
  ).toBeVisible();
  await page.getByRole("button", { name: /^Favorites/ }).click();
  await expect(page.locator("li.fm-row .fm-title")).toHaveText([
    "Cache the region table",
  ]);
  await expect(autoUpdate(page)).toHaveAttribute("aria-pressed", "false");

  host.set("slow", null);
  await expect(page.getByText(/Refreshing…$/)).toBeHidden();
  await expect(page.locator("li.fm-row")).toHaveCount(1);
});

test("a login that has gone asks to reconnect, and comes back", async ({
  host,
}) => {
  const { page } = await host.launch();
  await adopt(page);
  await expect(titles(page, "Broken")).toHaveCount(1);
  host.set("offline-login", "");
  await refresh(page).click();
  await expect(page.locator("li.fm-row")).toHaveCount(0);
  host.set("offline-login", null);
  await page.getByRole("button", { name: "Reconnect GitHub" }).click();
  await adopt(page);
  await expect(titles(page, "Broken")).toHaveCount(1);
});

test("signing in again to the same account brings the list back", async ({
  host,
}) => {
  const { page } = await host.launch();
  await adopt(page);
  await expect(titles(page, "Broken")).toHaveCount(1);
  host.set("offline-login", "");
  await refresh(page).click();
  await page.getByRole("button", { name: "Reconnect GitHub" }).click();
  await expect(page.getByText("You are signed out of GitHub")).toBeVisible();
  // Gone only now, so what Reconnect itself refreshed is no help.
  host.set("offline-login", null);
  await page.getByRole("button", { name: "Reconnect GitHub" }).click();
  await expect(titles(page, "Broken")).toHaveCount(1);
});

test("choosing the repository that is shown keeps its issues", async ({
  host,
}) => {
  const { page } = await host.launch();
  await adopt(page);
  await expect(titles(page, "Broken")).toHaveCount(1);
  await page.getByRole("button", { name: "Issues" }).last().click();
  const issue = page.getByRole("button", { name: /^CSV import drops rows/ });
  await expect(issue).toBeVisible();
  // Only its pull requests name this repository, and each refresh anew.
  await refreshBehind(page);
  await page
    .getByRole("region", { name: "Issues" })
    .getByRole("button", { name: /tallgrass\/ledger-web/ })
    .click();
  await page
    .getByRole("menuitemradio", { name: "tallgrass/ledger-web" })
    .click();
  await expect(page.getByRole("menuitemradio")).toHaveCount(0);
  await expect(issue).toBeVisible();
});
