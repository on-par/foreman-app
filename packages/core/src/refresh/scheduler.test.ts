import { describe, expect, it } from "vitest";
import { fixturePRs } from "../triage";
import type { SchedulerEffect, SchedulerEvent } from "./model";
import { isSettled, scheduleRefresh, startScheduler } from "./scheduler";

const start = Date.parse("2026-12-13T16:00:00Z");
const second = 1000;
const minute = 60 * second;
const at = (ms: number) => new Date(start + ms).toISOString();

const limit = { cost: 4, limit: 5000, remaining: 4000, resetAt: at(0) };
const done = { type: "refreshed", limit, isSettled: true } as const;
const unsettled = { ...done, isSettled: false };
const ask = { type: "refreshRequested" } as const;
const tick = { type: "timerFired" } as const;
const show = (window: "focused" | "blurred" | "hidden") =>
  ({ type: "windowChanged", window }) as const;

/** One scheduler with a clock that only the test moves. */
function setup(window: "focused" | "blurred" | "hidden" = "focused") {
  let state = startScheduler({ window, autoRefresh: true });
  let now = start;
  return {
    wait: (ms: number) => {
      now += ms;
    },
    status: () => state.status,
    send: (event: SchedulerEvent): readonly SchedulerEffect[] => {
      const [next, effects] = scheduleRefresh(state, event, now);
      state = next;
      return effects;
    },
  };
}

const refreshes = [{ type: "clearTimer" }, { type: "refresh" }];
const waits = (ms: number) => [{ type: "setTimer", ms }];
const stops = [{ type: "clearTimer" }];

describe("how often it refreshes", () => {
  it.each([
    ["focused", waits(minute)],
    ["blurred", waits(5 * minute)],
    ["hidden", stops],
  ] as const)("depends on the window: %s", (window, expected) => {
    const { send } = setup(window);
    expect(send(ask)).toEqual(refreshes);
    expect(send(done)).toEqual(expected);
  });

  it("refreshes when the timer fires", () => {
    const { send, wait, status } = setup();
    send(ask);
    send(done);
    wait(minute);
    expect(send(tick)).toEqual(refreshes);
    expect(status()).toEqual({ state: "loading" });
  });

  it("catches up at once when the window comes back late", () => {
    const { send, wait } = setup();
    send(ask);
    send(done);
    wait(20 * second);
    expect(send(show("hidden"))).toEqual(stops);
    expect(send(show("focused"))).toEqual(waits(40 * second));
    send(show("blurred"));
    wait(40 * second);
    expect(send(show("focused"))).toEqual(refreshes);
  });

  it("slows down when under a tenth of the limit is left", () => {
    const { send } = setup();
    send(ask);
    expect(send({ ...unsettled, limit: { ...limit, remaining: 499 } })).toEqual(
      waits(5 * minute),
    );
    send(ask);
    expect(send({ ...done, limit: { ...limit, remaining: 500 } })).toEqual(
      waits(minute),
    );
  });
});

describe("the auto-update toggle", () => {
  it("stops the timer, but not a refresh the user asks for", () => {
    const { send } = setup();
    send(ask);
    send(done);
    expect(send({ type: "autoRefreshChanged", on: false })).toEqual(stops);
    expect(send(ask)).toEqual(refreshes);
    expect(send(done)).toEqual(stops);
  });

  it("refreshes an old list as soon as it is on again", () => {
    const { send, wait } = setup();
    send({ type: "autoRefreshChanged", on: false });
    send(ask);
    send(done);
    wait(2 * minute);
    expect(send({ type: "autoRefreshChanged", on: true })).toEqual(refreshes);
  });
});

describe("a refresh that is asked for", () => {
  it("runs once more when an older one was still going", () => {
    const { send } = setup();
    send(ask);
    expect(send(ask)).toEqual([]);
    expect(send(ask)).toEqual([]);
    expect(send(done)).toEqual(refreshes);
    expect(send(done)).toEqual(waits(minute));
  });
});

describe("a rate limit", () => {
  it("stops everything until the host allows it again", () => {
    const { send, wait, status } = setup();
    send(ask);
    const retryAt = at(3 * minute);
    expect(send({ type: "rateLimited", retryAt })).toEqual(waits(3 * minute));
    expect(status()).toEqual({ state: "rateLimited", retryAt });
    wait(minute);
    expect(send(ask)).toEqual([]);
    expect(send(show("hidden"))).toEqual(stops);
    expect(send(show("blurred"))).toEqual(waits(2 * minute));
    wait(2 * minute);
    expect(send(tick)).toEqual(refreshes);
  });

  it("still tries again when auto-update is off, as the banner says", () => {
    const { send } = setup();
    send({ type: "autoRefreshChanged", on: false });
    send(ask);
    expect(send({ type: "rateLimited", retryAt: at(minute) })).toEqual(
      waits(minute),
    );
  });

  it("never retries in a loop when this clock is ahead", () => {
    const { send } = setup();
    send(ask);
    send(ask);
    expect(send({ type: "rateLimited", retryAt: at(-minute) })).toEqual(
      waits(10 * second),
    );
  });
});

describe("a refresh that fails", () => {
  it("tries again later after an error", () => {
    const { send, status } = setup();
    send(ask);
    expect(send({ type: "refreshFailed", state: "error" })).toEqual(
      waits(minute),
    );
    expect(status()).toEqual({ state: "error" });
  });

  it("waits for the user when it is disconnected", () => {
    const { send, wait } = setup();
    send(ask);
    expect(send({ type: "refreshFailed", state: "disconnected" })).toEqual(
      stops,
    );
    wait(10 * minute);
    expect(send(show("focused"))).toEqual(stops);
    expect(send(ask)).toEqual(refreshes);
  });
});

describe("an answer the host has not worked out", () => {
  it("looks again soon, but gives up after a few times", () => {
    const { send, wait } = setup();
    send(ask);
    for (const seconds of [5, 10, 20]) {
      expect(send(unsettled)).toEqual(waits(seconds * second));
      wait(seconds * second);
      expect(send(tick)).toEqual(refreshes);
    }
    expect(send(unsettled)).toEqual(waits(minute));
    // An action of the user can start it again.
    send(ask);
    expect(send(unsettled)).toEqual(waits(5 * second));
  });

  it("is about open PRs only, because a draft never has one", () => {
    const [pr] = fixturePRs;
    if (!pr) throw new Error("Expected a fixture");
    const unknown = { ...pr, mergeState: "unknown" } as const;
    expect(isSettled([{ ...unknown, isDraft: true }])).toBe(true);
    expect(isSettled([{ ...unknown, isDraft: false }])).toBe(false);
  });
});
