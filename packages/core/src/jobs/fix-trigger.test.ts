import { expect, it } from "vitest";
import { fixTrigger } from "./fix-trigger";

const healthy = {
  mergeState: "clean",
  requiredChecks: "passing",
  optionalChecks: "none",
} as const;

it("fixes a conflict before failing checks", () => {
  expect(
    fixTrigger({
      ...healthy,
      mergeState: "conflict",
      requiredChecks: "failing",
    }),
  ).toBe("mergeConflict");
});

it("fixes failing checks, also those that are not required", () => {
  expect(fixTrigger({ ...healthy, requiredChecks: "failing" })).toBe(
    "checksFailing",
  );
  expect(fixTrigger({ ...healthy, optionalChecks: "failing" })).toBe(
    "checksFailing",
  );
});

it("has nothing to do on a pull request that only waits", () => {
  expect(
    fixTrigger({ ...healthy, mergeState: "behind", requiredChecks: "pending" }),
  ).toBeNull();
});
