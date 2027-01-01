import { createFakeProcess } from "@foreman-app/core";
import { describe, expect, it, vi } from "vitest";
import { graphqlAnswer, profile } from "../gh/fixtures";
import { createGhRunner } from "../gh/runner";
import { checksRecording, runsRecording } from "./fixtures";
import { createCiProvider } from "./provider";

const repo = { owner: "tallgrass", name: "ledger-web" };
const pr = { repo, number: 214, headSha: "1111111aaaa" };
const setup = (answer: Parameters<typeof createFakeProcess>[0]) => {
  const log = vi.fn();
  const runner = createGhRunner(createFakeProcess(answer), profile, log);
  return { ci: createCiProvider(runner, profile, log), log };
};

describe("createCiProvider", () => {
  it("lists the checks of a PR", async () => {
    const [page] = checksRecording as [{ data: object }];
    const { ci } = setup(() => graphqlAnswer(page.data));

    expect(await ci.listChecks(pr)).toHaveLength(6);
  });

  it("rejects when only some checks could be read", async () => {
    const [page] = checksRecording as [{ data: object }];
    const { ci } = setup(() =>
      graphqlAnswer(page.data, [{ message: "Something failed" }]),
    );

    await expect(ci.listChecks(pr)).rejects.toMatchObject({ code: "failed" });
  });

  it("lists the workflow runs of a commit", async () => {
    const { ci } = setup(() => ({ stdout: JSON.stringify(runsRecording) }));

    expect(await ci.listRuns(pr)).toHaveLength(5);
  });

  it.each(["not json", "{}"])("rejects runs printed as %s", async (stdout) => {
    const { ci, log } = setup(() => ({ stdout }));

    await expect(ci.listRuns(pr)).rejects.toMatchObject({ code: "failed" });
    expect(log).toHaveBeenCalledOnce();
  });

  it("passes on why the runs could not be read", async () => {
    const { ci } = setup(() => ({ exitCode: 4, stderr: "gh auth login" }));

    await expect(ci.listRuns(pr)).rejects.toMatchObject({
      code: "notLoggedIn",
    });
  });
});
