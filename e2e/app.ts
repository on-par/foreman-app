import {
  test as base,
  type ElectronApplication,
  _electron,
  expect,
  type Page,
} from "@playwright/test";

export { expect };

interface Options {
  /** Opens the app on fixtures instead of its start page. */
  fixtures: boolean;
}

/** Launches the built app, and fails the test on any error in its console. */
export const test = base.extend<
  Options & { app: ElectronApplication; page: Page }
>({
  fixtures: [false, { option: true }],
  app: async ({ fixtures, colorScheme }, use, testInfo) => {
    const app = await _electron.launch({
      args: [
        "apps/desktop",
        `--user-data-dir=${testInfo.outputPath("user-data")}`,
      ],
      colorScheme,
      env: {
        ...(process.env as Record<string, string>),
        FOREMAN_FIXTURE_MODE: fixtures ? "1" : "0",
      },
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
