import type { ElectronApplication, Page } from "@playwright/test";
import { expect, test } from "./app";

test.use({ fixtures: true });

const group = (page: Page, name: string) => page.getByRole("region", { name });
const titles = (page: Page, name: string) =>
  group(page, name).getByRole("listitem").locator(".fm-title");
const row = (page: Page, title: string) =>
  page.locator("li.fm-row", { hasText: title });
const stat = (page: Page, name: string) =>
  page.getByRole("region", { name: "Open PRs" }).getByRole("button", { name });
test.beforeEach(async ({ page }) => {
  // The first launch on a busy machine can take longer than one assertion.
  await expect(page.getByRole("main")).toBeVisible({ timeout: 30_000 });
});

const main = (page: Page) => page.getByRole("main");

/** Makes the next refresh bring this scenario, then refreshes. */
async function refreshTo(page: Page, scenario: string) {
  await page.evaluate((name) => {
    location.hash = `#/fixtures/${name}`;
  }, scenario);
  // Not a real click, which would move focus, as a timed refresh does not.
  await page.getByRole("button", { name: "Refresh" }).dispatchEvent("click");
}

async function setWidth(app: ElectronApplication, page: Page, width: number) {
  await app.evaluate(({ BrowserWindow }, w) => {
    BrowserWindow.getAllWindows()[0]?.setContentSize(w, 800);
  }, width);
  await expect.poll(() => page.evaluate(() => innerWidth)).toBe(width);
}

/** Every box that would scroll sideways, or that cuts off what is in it. */
const overflowing = (page: Page) =>
  page.evaluate(() =>
    [
      document.documentElement,
      ...document.querySelectorAll(
        ".fm-shell-main, .fm-topbar, .fm-row, .fm-columns, .fm-card, .fm-chat, [role='dialog']",
      ),
    ]
      .filter((box) => box.scrollWidth > box.clientWidth)
      .map((box) => `${box.className}: ${box.textContent?.slice(0, 40)}`),
  );

test("groups the pull requests and says why each is there", async ({
  page,
}) => {
  await expect(titles(page, "Broken")).toHaveText([
    "Fix rounding in report totals",
    "Empty state for the reports tab",
  ]);
  await expect(titles(page, "Needs your attention")).toHaveText([
    "Send a digest when an export finishes",
    "Page through long account lists",
    "Add an audit log to exports",
  ]);
  const quiet = group(page, "Nothing for you right now");
  await expect(quiet.getByRole("listitem").locator(".fm-title")).toHaveCount(5);
  await quiet.getByRole("button", { name: "Show 3 more" }).click();
  await expect(titles(page, "Nothing for you right now")).toHaveCount(8);

  await expect(row(page, "Fix rounding in report totals")).toContainText(
    "checks failing",
  );
  await expect(row(page, "Add an audit log to exports")).toContainText(
    "ready to merge",
  );
  await expect(row(page, "Cache the region table")).not.toContainText(
    "ready to merge",
  );
  await expect(row(page, "Translate export emails")).not.toContainText(
    "changes requested",
  );
});

test("counts every stat, and a stat filters until it is clicked again", async ({
  page,
}) => {
  for (const [name, count] of [
    ["All open", 13],
    ["Ready to merge", 2],
    ["Needs attention", 5],
    ["Awaiting review", 6],
    ["Draft", 3],
    ["Stale 30d+", 2],
  ] as const)
    await expect(stat(page, name)).toHaveText(`${name}${count}`);

  await stat(page, "Ready to merge").click();
  await expect(page.locator("li.fm-row .fm-title")).toHaveText([
    "Add an audit log to exports",
    "Cache the region table",
  ]);
  await expect(group(page, "Broken")).toBeHidden();

  await stat(page, "Ready to merge").click();
  await expect(titles(page, "Broken")).toHaveCount(2);
});

test("tabs and search filter the list from the keyboard", async ({ page }) => {
  await expect(titles(page, "Broken")).toHaveCount(2);
  await page.keyboard.press("4");
  await expect(page.locator("li.fm-row .fm-title")).toHaveText([
    "Fix rounding in report totals",
    "Empty state for the reports tab",
    "Cache the region table",
  ]);

  await page.keyboard.press("/");
  await page.keyboard.type("region");
  await expect(page.locator("li.fm-row .fm-title")).toHaveText([
    "Cache the region table",
  ]);
  await page.keyboard.press("Escape");
  await expect(page.locator("li.fm-row")).toHaveCount(3);
});

test("a rate limit keeps the stale list under a banner", async ({ page }) => {
  await expect(titles(page, "Broken")).toHaveCount(2);
  await refreshTo(page, "rateLimited");
  await expect(group(page, "GitHub is limiting requests.")).toContainText(
    "Trying again in 2:41.",
  );
  await expect(titles(page, "Broken")).toHaveCount(2);
  await expect(stat(page, "All open")).toHaveText("All open13");
});

test("a lost connection comes back with Reconnect", async ({ page }) => {
  await expect(titles(page, "Broken")).toHaveCount(2);
  await refreshTo(page, "disconnected");
  await expect(page.locator("li.fm-row")).toHaveCount(0);
  await page.getByRole("button", { name: "Reconnect GitHub" }).click();
  await expect(titles(page, "Broken")).toHaveCount(2);
});

test("a first load that fails says so, and Try again loads the list", async ({
  page,
}) => {
  await page.evaluate(() => {
    location.hash = "#/fixtures/failed";
  });
  await page.reload();
  const problem = group(page, "Something went wrong.");
  await expect(problem).toBeVisible();
  await expect(page.locator("li.fm-row")).toHaveCount(0);

  // It fails again, and still offers a way out.
  await problem.getByRole("button", { name: "Try again" }).click();
  await expect(problem).toBeVisible();

  await page.evaluate(() => {
    location.hash = "#/fixtures";
  });
  await problem.getByRole("button", { name: "Try again" }).click();
  await expect(titles(page, "Broken")).toHaveCount(2);
  await expect(problem).toBeHidden();
});

test("a first load that is rate limited offers Try again", async ({ page }) => {
  await page.evaluate(() => {
    location.hash = "#/fixtures/rateLimited";
  });
  await page.reload();
  const problem = group(page, "Something went wrong.");
  await expect(problem).toBeVisible();

  await page.evaluate(() => {
    location.hash = "#/fixtures";
  });
  await problem.getByRole("button", { name: "Try again" }).click();
  await expect(titles(page, "Broken")).toHaveCount(2);
});

test("a refresh that fails keeps the list", async ({ page }) => {
  await expect(titles(page, "Broken")).toHaveCount(2);
  const logged = page.waitForEvent("console", (message) =>
    message.text().includes("triage.load"),
  );
  await refreshTo(page, "failed");
  await logged;
  await expect(titles(page, "Broken")).toHaveCount(2);
  await expect(group(page, "Something went wrong.")).toBeHidden();
});

test("cancelling a merge leaves the row alone, and confirming merges it", async ({
  page,
}) => {
  const ready = row(page, "Add an audit log to exports");
  const dialog = page.getByRole("dialog", { name: "Merge pull request?" });
  const before = await ready.innerText();

  await ready.focus();
  await page.keyboard.press("Enter");
  await expect(dialog).toContainText("#226");
  // Focus starts on Cancel, so a second Enter never merges.
  await expect(dialog.getByRole("button", { name: "Cancel" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(dialog).toBeHidden();
  expect(await ready.innerText()).toBe(before);

  await page.keyboard.press("Enter");
  await expect(dialog).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  expect(await ready.innerText()).toBe(before);

  await ready.getByRole("button", { name: "Merge" }).click();
  await dialog.getByRole("button", { name: "Merge pull request" }).click();
  await expect(dialog).toBeHidden();
  await expect(ready).toContainText("Merged");
});

test("Copy link puts the address of the pull request on the clipboard", async ({
  app,
  page,
}) => {
  const read = () => app.evaluate(({ clipboard }) => clipboard.readText());
  const write = (text: string) =>
    app.evaluate(({ clipboard }, value) => clipboard.writeText(value), text);
  const before = await read();
  await write("");

  await row(page, "Add an audit log to exports").focus();
  await page.keyboard.press(".");
  await page.getByRole("menuitem", { name: "Copy link" }).click();

  try {
    await expect
      .poll(read)
      .toBe("https://github.com/tallgrass/ledger-web/pull/226");
  } finally {
    await write(before);
  }
});

test("a pull request can be approved without a mouse", async ({ page }) => {
  const asked = row(page, "Send a digest when an export finishes");
  await asked.focus();
  const approve = asked.getByRole("button", { name: "Approve…" });
  while (!(await approve.evaluate((it) => it === document.activeElement))) {
    await page.keyboard.press("Tab");
    // Tab stays on this row's own controls until it gets there.
    await expect(asked.locator(":focus")).toHaveCount(1);
  }
  await page.keyboard.press("Enter");

  const dialog = page.getByRole("dialog", { name: "Approve pull request?" });
  await expect(dialog.getByRole("button", { name: "Cancel" })).toBeFocused();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  await expect(asked).toContainText("Approved");
});

test("Fix leaves focus on its row when its button goes away", async ({
  page,
}) => {
  const broken = row(page, "Fix rounding in report totals");
  await broken.getByRole("button", { name: "Fix", exact: true }).click();
  await expect(broken).toContainText("Fix queued");
  await expect(broken).toBeFocused();
});

test("a refresh never moves the row whose menu is open", async ({ page }) => {
  const attention = titles(page, "Needs your attention");
  const pinned = row(page, "Add an audit log to exports");
  await pinned.focus();
  await page.keyboard.press(".");
  const menu = page.getByRole("menu");
  await expect(menu).toBeVisible();

  // A more urgent PR arrives above it, and its own place in the order changes.
  await refreshTo(page, "refreshed");
  await expect(attention).toHaveText([
    "Round exported amounts",
    "Send a digest when an export finishes",
    "Add an audit log to exports",
    "Page through long account lists",
  ]);
  await expect(menu).toBeVisible();
  await expect(pinned.getByRole("img", { name: "2 comments" })).toBeVisible();

  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();
  await page.keyboard.press("k");
  await expect(row(page, "Send a digest")).toBeFocused();
  await page.keyboard.press("j");
  await expect(pinned).toBeFocused();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Merge pull request?" });
  await expect(dialog).toContainText("#226");
  await page.keyboard.press("Escape");

  // With nothing to hold, the next refresh puts it in its own place.
  await page.evaluate(() => (document.activeElement as HTMLElement).blur());
  await refreshTo(page, "refreshed");
  await expect(attention).toHaveText([
    "Round exported amounts",
    "Send a digest when an export finishes",
    "Page through long account lists",
    "Add an audit log to exports",
  ]);
});

test("the nav toggles from the keyboard and remembers the choice", async ({
  page,
}) => {
  const expand = page.getByRole("button", { name: "Expand navigation" });
  const collapse = page.getByRole("button", { name: "Collapse navigation" });
  await expect(expand).toBeVisible();
  await page.keyboard.press("[");
  await expect(collapse).toBeVisible();

  await page.reload();
  await expect(collapse).toBeVisible();
  await collapse.press("Enter");
  await expect(expand).toBeVisible();
  await page.reload();
  await expect(expand).toBeVisible();
});

test("menus, chat and an issue open and close from the keyboard", async ({
  page,
}) => {
  const first = row(page, "Fix rounding in report totals");
  await expect(first).toBeVisible();

  await page.keyboard.press("j");
  await expect(first).toBeFocused();
  await page.keyboard.press(".");
  await expect(page.getByRole("menuitem", { name: "Copy link" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toBeHidden();
  await expect(
    first.getByRole("button", { name: "More actions" }),
  ).toBeFocused();

  const bell = page.getByRole("button", { name: "Jobs, 2 unread" });
  await bell.press("Enter");
  const jobs = page.getByRole("dialog", { name: "Jobs" });
  await expect(jobs).toContainText("Fix pushed. Review the PR.");
  await page.keyboard.press("Escape");
  await expect(jobs).toBeHidden();
  await expect(bell).toBeFocused();

  await page.keyboard.press("c");
  const chat = page.getByRole("dialog", { name: "Agent chat" });
  await expect(chat.getByRole("textbox")).toBeFocused();
  await page.keyboard.type("Update my branches");
  await page.keyboard.press("Enter");
  await expect(chat).toContainText("Update 2 branches?");
  await page.keyboard.press("Escape");
  await expect(chat).toBeHidden();
  await expect(bell).toBeFocused();

  await page
    .getByRole("navigation")
    .getByRole("button", { name: "Issues" })
    .press("Enter");
  const issue = page.getByRole("button", { name: /^CSV import drops rows/ });
  await issue.press("Enter");
  const detail = page.getByRole("dialog", { name: /^CSV import drops rows/ });
  await expect(detail).toContainText("Implement with Codex");
  await page.keyboard.press("Escape");
  await expect(detail).toBeHidden();
  await expect(issue).toBeFocused();

  await page.keyboard.press("?");
  const shortcuts = page.getByRole("dialog", { name: "Keyboard shortcuts" });
  await expect(shortcuts).toContainText("Expand or collapse navigation");
  await expect(shortcuts).not.toContainText("Next pull request");
  await page.keyboard.press("Escape");
  await expect(shortcuts).toBeHidden();
});

test("implementing an issue shows its run in the list", async ({ page }) => {
  await page
    .getByRole("navigation")
    .getByRole("button", { name: "Issues" })
    .click();
  const title = "Let people pick the first month of the fiscal year";
  await page.getByRole("button", { name: title }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Implement with Codex" })
    .click();
  await expect(page.getByRole("dialog")).toContainText("Queued");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("row", { name: title })).toContainText("Queued");
});

test("Approve… stays beside Review with the nav and chat open", async ({
  app,
  page,
}) => {
  const asked = row(page, "Send a digest when an export finishes");
  const top = async (name: string) =>
    (await asked.getByRole("button", { name, exact: true }).boundingBox())?.y;
  const isRoleCutOff = () =>
    asked
      .getByText("Reviewer", { exact: true })
      .evaluate((label) => label.scrollWidth > label.clientWidth);
  await expect(asked).toBeVisible();

  const checkWidths = async (panels: string) => {
    for (const width of [900, 1024, 1200, 1280, 1366, 1440]) {
      await setWidth(app, page, width);
      await expect
        .poll(
          async () => (await top("Approve…")) === (await top("Review")),
          `${panels}, ${width} px`,
        )
        .toBe(true);
      if (width > 900)
        expect(await isRoleCutOff(), `${panels}, ${width} px`).toBe(false);
      expect(await overflowing(page), `${panels}, ${width} px`).toEqual([]);
    }
  };
  await checkWidths("no panels");
  await page.keyboard.press("[");
  await checkWidths("nav");
  await page.keyboard.press("c");
  await expect(page.getByRole("dialog")).toBeVisible();
  await checkWidths("nav and chat");
});

for (const colorScheme of ["light", "dark"] as const)
  test.describe(colorScheme, () => {
    test.use({ colorScheme });

    // The `app` fixture also fails this on any error in the console.
    test("shows every screen at 900 px without sideways scroll", async ({
      app,
      page,
    }, testInfo) => {
      const check = async (name: string) => {
        await testInfo.attach(name, {
          body: await page.screenshot(),
          contentType: "image/png",
        });
        expect(await overflowing(page), name).toEqual([]);
      };
      await expect(titles(page, "Broken")).toHaveCount(2);
      expect(
        await page.evaluate(
          () => matchMedia("(prefers-color-scheme: dark)").matches,
        ),
      ).toBe(colorScheme === "dark");

      await setWidth(app, page, 900);
      await check("triage");
      await page.keyboard.press("[");
      await check("triage, nav expanded");
      await page.keyboard.press("c");
      await expect(page.getByRole("dialog")).toBeVisible();
      await check("triage, nav and chat");
      await page.keyboard.press("Escape");

      await page
        .getByRole("navigation")
        .getByRole("button", { name: "Issues" })
        .click();
      const issue = main(page).getByRole("button", { name: /^CSV import/ });
      await expect(issue).toBeVisible();
      await check("issues, nav expanded");
      await page.keyboard.press("c");
      await expect(page.getByRole("dialog")).toBeVisible();
      await check("issues, nav and chat");
      await page.keyboard.press("Escape");
      await issue.click();
      await expect(page.getByRole("dialog")).toBeVisible();
      await check("issue detail");
    });
  });
