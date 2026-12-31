import { describe, expect, it } from "vitest";
import { lint } from "./lint";

const restricted = "@typescript-eslint/no-restricted-imports";
const undeclared = "import-x/no-extraneous-dependencies";
const node = "import-x/no-nodejs-modules";

describe("dependency direction", () => {
  it.each([
    ["packages/core/src/a.ts", "@foreman-app/ui", restricted],
    ["packages/core/src/a.ts", "react", restricted],
    ["packages/core/src/a.ts", "node:fs", node],
    ["packages/core/src/a.ts", "zod", undeclared],
    ["packages/core/src/a.ts", "vitest", undeclared],
    [
      "packages/core/src/a.ts",
      "../../ui/src/index",
      "import-x/no-relative-packages",
    ],
    ["packages/ui/src/a.ts", "@foreman-app/core", restricted],
    ["packages/ui/src/a.ts", "@foreman-app/providers", restricted],
    ["packages/ui/src/a.ts", "electron", restricted],
    ["packages/providers/src/a.ts", "@foreman-app/harnesses", restricted],
    ["packages/harnesses/src/a.ts", "@foreman-app/ui", restricted],
    ["apps/desktop/src/renderer/a.ts", "electron", restricted],
    ["apps/desktop/src/renderer/a.ts", "node:fs", node],
    ["apps/desktop/src/renderer/a.ts", "../main/ipc", restricted],
  ])("%s may not import %s", async (file, source, rule) => {
    expect(
      await lint(file, `import * as x from "${source}"; export { x };`),
    ).toContain(rule);
  });

  it.each([
    ["packages/ui/src/a.ts", `import type * as x from "@foreman-app/core";`],
    ["packages/ui/src/a.ts", `import * as x from "react";`],
    ["packages/providers/src/a.ts", `import * as x from "@foreman-app/core";`],
    ["packages/harnesses/src/a.ts", `import * as x from "node:path";`],
    ["packages/core/src/a.test.ts", `import * as x from "vitest";`],
    ["apps/desktop/src/main/a.ts", `import * as x from "@foreman-app/core";`],
    ["apps/desktop/src/renderer/a.ts", `import * as x from "@foreman-app/ui";`],
  ])("%s may %s", async (file, code) => {
    expect(await lint(file, `${code} export type { x };`)).toEqual([]);
  });
});
