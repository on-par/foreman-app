import { DatabaseSync } from "node:sqlite";
import {
  fixturePRs,
  type GitHostProvider,
  type NormalizedPR,
  type ProviderFailure,
  ProviderError,
  type TriageSnapshot,
} from "@foreman-app/core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { migrate } from "../store/database";
import { migrations } from "../store/migrations";
import { createPrCache } from "../store/pr-cache";
import { createProfileStore } from "../store/profiles";
import { createSettings } from "../store/settings";
import { createTriage } from "./triage";
import type { WindowState } from "./window";

const start = new Date("2026-12-13T16:00:00Z");
const minute = 60_000;
const [template] = fixturePRs;

beforeEach(() => {
  vi.useFakeTimers({ now: start });
});
afterEach(() => {
  vi.useRealTimers();
});

const makePr = (number: number, change: Partial<NormalizedPR> = {}) =>
  ({
    ...template,
    mergeState: "clean",
    ...change,
    id: `PR_${number}`,
    number,
  }) as NormalizedPR;
const numbers = ({ prs }: Pick<TriageSnapshot, "prs">) =>
  prs.map(({ number }) => number);

type Page = Awaited<ReturnType<GitHostProvider["listPullRequests"]>>;
const page = (prs: NormalizedPR[], nextCursor: string | null = null): Page => ({
  items: prs,
  nextCursor,
  limit: {
    cost: 4,
    limit: 5000,
    remaining: 4000,
    resetAt: start.toISOString(),
  },
});

/** Two accounts on one database, and a GitHub that answers for each login. */
async function setup() {
  const db = new DatabaseSync(":memory:");
  migrate(db, migrations);
  const log = vi.fn();
  const settings = createSettings(db, log);
  const profiles = createProfileStore(db, settings, log);
  const cache = createPrCache(db, log);
  const save = (id: string, login: string) =>
    profiles.save({
      id,
      name: id,
      hostAccount: {
        provider: "github",
        host: "github.com",
        configDir: `/data/${id}`,
        login,
      },
      harnessLogins: {},
    });
  await save("work", "mrivera");
  await save("home", "mrivera-dev");
  await profiles.setActive("work");

  const answers = new Map<string, (cursor?: string) => Promise<Page>>();
  const requests: string[] = [];
  const answer = (login: string, ...prs: NormalizedPR[]) =>
    answers.set(login, () => Promise.resolve(page(prs)));
  const fail = (login: string, failure: ProviderFailure) =>
    answers.set(login, () => Promise.reject(new ProviderError(failure)));
  /** The next requests hang until the returned function gives the answer. */
  const hold = (login: string) => {
    const gate = Promise.withResolvers<Page>();
    answers.set(login, () => gate.promise);
    return (...prs: NormalizedPR[]) => gate.resolve(page(prs));
  };

  const sent: TriageSnapshot[] = [];
  const window: { state: WindowState } = { state: "focused" };
  /** Starts the app, again on the same data when it is called twice. */
  const launch = () =>
    createTriage({
      log,
      send: (_event, payload) => sent.push(payload as TriageSnapshot),
      profiles,
      cache,
      settings,
      windowState: () => window.state,
      createHost: ({ hostAccount: { login = "", host } }) => ({
        id: "github",
        host,
        viewer: () => Promise.resolve({ login }),
        listRepositories: () => Promise.resolve([]),
        listPullRequests: ({ cursor }) => {
          requests.push(login);
          return answers.get(login)?.(cursor) ?? Promise.resolve(page([]));
        },
      }),
    });
  /** Lets everything that does not wait for a timer finish. */
  const settle = () => vi.advanceTimersByTimeAsync(0);
  return {
    ...{ answers, answer, fail, hold, requests, sent, window, log },
    ...{ launch, settle, save, profiles, cache },
  };
}

it("shows the cached list at once after a restart, then the fresh one", async () => {
  const { answer, launch, settle, sent } = await setup();
  answer("mrivera", makePr(1));
  await launch().refresh();
  vi.setSystemTime(start.getTime() + 60 * minute);
  answer("mrivera", makePr(1), makePr(2));

  const cached = await launch().get();
  expect(cached).toMatchObject({
    profileId: "work",
    viewer: { login: "mrivera" },
    updatedAt: start.toISOString(),
    refresh: { state: "loading" },
  });
  expect(numbers(cached)).toEqual([1]);

  await settle();
  const fresh = sent.at(-1);
  expect(fresh && numbers(fresh)).toEqual([1, 2]);
  expect(fresh).toMatchObject({
    updatedAt: "2026-12-13T17:00:00.000Z",
    refresh: { state: "ready" },
  });
});

it("loads every page and lists a PR once", async () => {
  const { answers, launch } = await setup();
  answers.set("mrivera", (cursor) =>
    Promise.resolve(
      cursor === "2"
        ? page([makePr(2), makePr(3)])
        : page([makePr(1), makePr(2)], "2"),
    ),
  );
  expect(numbers(await launch().refresh())).toEqual([1, 2, 3]);
});

it("does not page through a huge list for ever", async () => {
  const { answers, launch, requests, log } = await setup();
  answers.set("mrivera", () =>
    Promise.resolve(page([makePr(requests.length)], "more")),
  );
  const { refresh } = await launch().refresh();
  expect(refresh).toEqual({ state: "ready" });
  expect(requests).toHaveLength(4);
  expect(log).toHaveBeenCalledWith("warn", "triage.refresh", "TOO_MANY_PAGES");
});

it("keeps the list through a rate limit and waits it out", async () => {
  const { answer, fail, launch, requests, sent } = await setup();
  const triage = launch();
  answer("mrivera", makePr(1));
  await triage.refresh();
  const retryAt = new Date(start.getTime() + 3 * minute).toISOString();
  fail("mrivera", { code: "rateLimited", retryAt });

  const limited = await triage.refresh();
  expect(limited.refresh).toEqual({ state: "rateLimited", retryAt });
  expect(numbers(limited)).toEqual([1]);

  answer("mrivera", makePr(2));
  await triage.refresh();
  await vi.advanceTimersByTimeAsync(3 * minute - 1);
  expect(requests).toHaveLength(2);
  await vi.advanceTimersByTimeAsync(1);
  expect(requests).toHaveLength(3);
  expect(numbers(sent.at(-1) ?? { prs: [] })).toEqual([2]);
});

it("polls while the window shows, and stops while it is hidden", async () => {
  const { launch, requests, window } = await setup();
  const triage = launch();
  await triage.refresh();
  await vi.advanceTimersByTimeAsync(minute);
  expect(requests).toHaveLength(2);
  window.state = "hidden";
  triage.windowChanged();
  await vi.advanceTimersByTimeAsync(60 * minute);
  expect(requests).toHaveLength(2);
});

it("remembers that auto-update is off", async () => {
  const { launch, requests } = await setup();
  await launch().setAutoRefresh(false);
  const triage = launch();
  expect((await triage.refresh()).autoRefresh).toBe(false);
  const { length } = requests;
  await vi.advanceTimersByTimeAsync(60 * minute);
  expect(requests).toHaveLength(length);
});

describe("switching profiles", () => {
  it("never shows a late answer under the other profile", async () => {
    const { answer, hold, launch, settle, sent, profiles } = await setup();
    const triage = launch();
    const release = hold("mrivera");
    answer("mrivera-dev", makePr(7));
    await triage.get();

    await profiles.setActive("home");
    expect(await triage.get()).toMatchObject({ profileId: "home", prs: [] });
    release(makePr(1));
    await settle();

    const shown = sent.map((s) => [s.profileId, s.viewer?.login, numbers(s)]);
    expect(shown).toContainEqual(["home", "mrivera-dev", [7]]);
    expect(shown).not.toContainEqual(["work", "mrivera", [1]]);
    // The answer still belongs to the profile that asked.
    await profiles.setActive("work");
    expect(numbers(await triage.get())).toEqual([1]);
  });

  it("refreshes only the active profile by itself", async () => {
    const { launch, requests, profiles } = await setup();
    const triage = launch();
    await triage.refresh();
    await profiles.setActive("home");
    await triage.refresh();
    requests.length = 0;
    await vi.advanceTimersByTimeAsync(2 * minute);
    expect(requests).toEqual(["mrivera-dev", "mrivera-dev"]);
  });
});

describe("an account that is gone before the answer arrives", () => {
  it("drops the list of a removed profile", async () => {
    const { hold, launch, settle, sent, profiles, requests } = await setup();
    const release = hold("mrivera");
    await launch().get();
    const { length } = sent;
    await settle();
    await profiles.remove("work");
    release(makePr(1));
    await vi.advanceTimersByTimeAsync(10 * minute);
    expect(sent).toHaveLength(length);
    expect(requests).toHaveLength(1);
  });

  it("drops the list of the login before", async () => {
    const { answer, hold, launch, settle, save, cache } = await setup();
    const triage = launch();
    const release = hold("mrivera");
    await triage.get();
    await settle();
    await save("work", "mrivera-new");
    release(makePr(1));
    await settle();
    expect(cache.get("work")).toBeNull();

    answer("mrivera-new", makePr(8));
    expect(numbers(await triage.refresh())).toEqual([8]);
  });
});

it("asks again when the user comes back from signing in", async () => {
  const { answer, fail, launch, settle } = await setup();
  const triage = launch();
  fail("mrivera", { code: "notLoggedIn" });
  expect((await triage.refresh()).refresh).toEqual({ state: "disconnected" });
  answer("mrivera", makePr(1));
  await triage.get();
  await settle();
  expect(numbers(await triage.get())).toEqual([1]);
});

it("fetches after a write, although an older refresh still runs", async () => {
  const { answer, hold, launch, settle } = await setup();
  const triage = launch();
  const ref = { repo: makePr(1).repo, number: 1 };
  const release = hold("mrivera");
  await triage.get();
  await settle();

  const refreshed = triage.refreshNow("work");
  await settle();
  answer("mrivera", makePr(1, { headSha: "after" }));
  release(makePr(1, { headSha: "before" }));
  await refreshed;

  expect(triage.findPullRequest("work", ref)?.headSha).toBe("after");
  expect(triage.findPullRequest("home", ref)).toBeNull();
  expect(
    triage.findPullRequest("work", { ...ref, repo: { owner: "x", name: "y" } }),
  ).toBeNull();
});
