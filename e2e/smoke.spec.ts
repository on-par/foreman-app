import {
  test as base,
  type ElectronApplication,
  _electron,
  expect,
  type Page,
} from "@playwright/test";

const test = base.extend<{ app: ElectronApplication; page: Page }>({
  // eslint-disable-next-line no-empty-pattern -- Playwright requires a destructured argument
  app: async ({}, use, testInfo) => {
    const app = await _electron.launch({
      args: [
        "apps/desktop",
        `--user-data-dir=${testInfo.outputPath("user-data")}`,
      ],
    });
    const main = app.process();
    const errors: string[] = [];
    app.context().on("console", (message) => {
      if (message.type() === "error") errors.push(message.text());
    });
    app.context().on("weberror", (error) => {
      errors.push(error.error().message);
    });
    await use(app);
    await app.close();
    expect(errors, "renderer errors").toEqual([]);
    // An unhandled main-process error makes the app exit with code 1.
    expect(main.exitCode, "main process exit code").toBe(0);
  },
  page: async ({ app }, use) => {
    await use(await app.firstWindow());
  },
});

test("boots and shows the version from the main process", async ({ page }) => {
  await expect(page.getByRole("heading", { name: "Foreman" })).toBeVisible();
  await expect(page.getByText(/^Version \d+\.\d+\.\d+$/)).toBeVisible();
});

test("the renderer has no Node access", async ({ page }) => {
  const globals = await page.evaluate(() => [
    typeof Reflect.get(window, "require"),
    typeof Reflect.get(window, "process"),
  ]);
  expect(globals).toEqual(["undefined", "undefined"]);
});

test("external links open in the system browser, never in the app", async ({
  app,
  page,
}) => {
  await app.evaluate(({ shell }) => {
    const opened: string[] = [];
    Reflect.set(globalThis, "opened", opened);
    shell.openExternal = (url) => {
      opened.push(url);
      return Promise.resolve();
    };
  });
  const url = page.url();

  await page.evaluate(() => {
    window.open("https://example.com/popup");
    window.open("file:///etc/hosts");
    location.assign("https://example.com/navigate");
  });

  await expect
    .poll(() =>
      app.evaluate(() => Reflect.get(globalThis, "opened") as string[]),
    )
    .toEqual(["https://example.com/popup", "https://example.com/navigate"]);
  expect(page.url()).toBe(url);
  expect(app.windows()).toHaveLength(1);
});

test("node:sqlite opens and migrates a database in the main process", async ({
  app,
}, testInfo) => {
  const row = await app.evaluate((_electron, path) => {
    const { DatabaseSync } = process.getBuiltinModule("node:sqlite");
    const db = new DatabaseSync(path);
    db.exec(`
      PRAGMA journal_mode = WAL;
      BEGIN;
      CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL) STRICT;
      PRAGMA user_version = 1;
      COMMIT;
    `);
    db.prepare("INSERT INTO settings VALUES (?, ?)").run("theme", "auto");
    const result = db
      .prepare("SELECT value, user_version FROM settings, pragma_user_version")
      .get();
    db.close();
    return { ...result };
  }, testInfo.outputPath("smoke.db"));
  expect(row).toEqual({ value: "auto", user_version: 1 });
});
