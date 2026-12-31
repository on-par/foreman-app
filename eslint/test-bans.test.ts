import { describe, expect, it } from "vitest";
import { lint } from "./lint";

const lintTest = (body: string) =>
  lint(
    "packages/core/src/example.test.ts",
    `import { expect, it, vi } from "vitest";
import { run } from "./example";
import { dep } from "./dep";
vi.fn(dep);
${body}`,
  );

describe("shallow-test bans", () => {
  it.each([
    ["no assertion", `it("a", () => { run(); });`, "vitest/expect-expect"],
    [
      "an assertion with no matcher",
      `it("a", () => { expect(run()); });`,
      "vitest/valid-expect",
    ],
    [
      "a snapshot alone",
      `it("a", () => { expect(run()).toMatchSnapshot(); });`,
      "local/no-snapshot-only-test",
    ],
    [
      "an inline snapshot alone, in a table test",
      `it.each([1])("a", () => { expect(run()).toMatchInlineSnapshot("1"); });`,
      "local/no-snapshot-only-test",
    ],
    [
      "mocking the module under test",
      `vi.mock("./example"); it("a", () => { expect(run()).toBe(1); });`,
      "local/no-mock-subject",
    ],
    [
      "mocking the module under test through import()",
      `vi.mock(import("./example")); it("a", () => { expect(run()).toBe(1); });`,
      "local/no-mock-subject",
    ],
    [
      "a constant assertion",
      `it("a", () => { run(); expect(true).toBe(true); });`,
      "local/no-constant-assertion",
    ],
    [
      "a computed constant assertion",
      `it("a", () => { run(); expect(1 + 1).toBe(2); });`,
      "local/no-constant-assertion",
    ],
    [
      "a focused test",
      `it.only("a", () => { expect(run()).toBe(1); });`,
      "vitest/no-focused-tests",
    ],
    [
      "a skipped test",
      `it.skip("a", () => { expect(run()).toBe(1); });`,
      "vitest/no-disabled-tests",
    ],
    [
      "a conditional expect",
      `it("a", () => { if (run()) { expect(run()).toBe(1); } });`,
      "vitest/no-conditional-expect",
    ],
  ])("rejects %s", async (_name, body, rule) => {
    expect(await lintTest(body)).toContain(rule);
  });

  it("accepts a behaviour test that mocks a dependency", async () => {
    expect(
      await lintTest(`vi.mock("./dep");
it("a", () => {
  const result = run();
  expect(result).toMatchSnapshot();
  expect(result).toBe(1);
});`),
    ).toEqual([]);
  });

  it("treats a test's only relative import as its subject", async () => {
    expect(
      await lint(
        "packages/core/src/behaviour.test.ts",
        `import { expect, it, vi } from "vitest";
import { run } from "./example";
vi.mock("./example");
it("a", () => { expect(run()).toBe(1); });`,
      ),
    ).toEqual(["local/no-mock-subject"]);
  });
});
