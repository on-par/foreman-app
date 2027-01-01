import { expect, it } from "vitest";
import { createConfirmations } from "./confirm";

function setup() {
  const clock = { now: 0 };
  let count = 0;
  const confirmations = createConfirmations<string>(
    () => `id-${++count}`,
    () => clock.now,
  );
  return { clock, confirmations };
}

it("gives each value back once", () => {
  const { confirmations } = setup();
  const merge = confirmations.add("merge");
  const close = confirmations.add("close");

  expect(confirmations.take(close)).toBe("close");
  expect(confirmations.take(merge)).toBe("merge");
  expect(confirmations.take(merge)).toBeNull();
  expect(confirmations.take("unknown")).toBeNull();
});

it("forgets a value that was cancelled", () => {
  const { confirmations } = setup();
  const id = confirmations.add("merge");
  confirmations.cancel(id);

  expect(confirmations.take(id)).toBeNull();
});

it("expires after two minutes", () => {
  const { clock, confirmations } = setup();
  const first = confirmations.add("first");
  const second = confirmations.add("second");

  clock.now = 119_999;
  expect(confirmations.take(first)).toBe("first");
  clock.now = 120_000;
  const third = confirmations.add("third");
  expect(confirmations.take(second)).toBeNull();
  expect(confirmations.take(third)).toBe("third");
});
