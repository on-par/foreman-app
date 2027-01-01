import type { ActionResult, CloudFailure } from "@foreman-app/core";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { CloudPanel, type CloudPanelProps } from "./CloudPanel";

const repo = { owner: "tallgrass", name: "ledger-web" };
const issue = { repo, number: 12 };

function setup(props: Partial<CloudPanelProps> = {}) {
  const confirm = vi.fn(() => Promise.resolve<ActionResult>({ ok: true }));
  const cancel = vi.fn();
  const act = vi.fn<CloudPanelProps["act"]>((request) =>
    Promise.resolve(
      request.action === "startCloudRun"
        ? {
            status: "confirm",
            summary: {
              action: request.action,
              target: request.issue,
              title: null,
              headSha: null,
              body: null,
            },
            confirm,
            cancel,
          }
        : { status: "done", result: { ok: true } },
    ),
  );
  const runs = vi.fn<CloudPanelProps["runs"]>(() =>
    Promise.resolve({
      ok: true,
      value: [
        {
          id: "r1",
          repo,
          issueNumber: 12,
          title: "Round totals",
          state: "running",
          startedAt: null,
          pullRequestUrl: null,
        },
      ],
    }),
  );
  render(
    <CloudPanel
      status={{ cloudRuns: "on", connected: true }}
      product="Foreman"
      onConnect={() => Promise.resolve(null)}
      onDisconnect={() => {}}
      repositories={() => Promise.resolve({ ok: true, value: [repo] })}
      queue={() => Promise.resolve({ ok: true, value: { repo, items: [] } })}
      runs={runs}
      act={act}
      {...props}
    />,
  );
  return { act, cancel, confirm, runs };
}
const button = (name: string) => screen.findByRole("button", { name });

it("takes a key once, empties the field, and shows why it was refused", async () => {
  let answer: (failure: CloudFailure | null) => void = () => {};
  const onConnect = vi.fn(
    () =>
      new Promise<CloudFailure | null>((resolve) => {
        answer = resolve;
      }),
  );
  setup({ status: { cloudRuns: "locked", connected: false }, onConnect });
  await userEvent.click(await button("Connect Foreman"));
  const field = screen.getByLabelText<HTMLInputElement>("API key");
  expect(field.type).toBe("password");

  await userEvent.type(field, " made-up-key {Enter}");
  expect(onConnect.mock.calls).toEqual([["made-up-key"]]);
  expect(field.value).toBe("");

  answer({ status: 401, code: "bad_key", message: "This key has expired." });
  expect((await screen.findByRole("alert")).textContent).toContain(
    "This key has expired. (401)",
  );

  await userEvent.type(field, "other-key{Enter}");
  answer(null);
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
});

it("starts a run only after the user confirms what the host will do", async () => {
  const { act, cancel, confirm, runs } = setup();
  const start = await button("Start run");
  expect(start).toHaveProperty("disabled", true);
  await userEvent.type(screen.getByLabelText("Issue number"), "12");
  await userEvent.click(start);
  expect(act).toHaveBeenCalledWith({ action: "startCloudRun", issue });
  let dialog = await screen.findByRole("dialog");
  expect(dialog.textContent).toContain("tallgrass/ledger-web #12");
  await userEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
  expect(cancel).toHaveBeenCalledOnce();
  expect(confirm).not.toHaveBeenCalled();

  await userEvent.click(await button("Start run"));
  dialog = await screen.findByRole("dialog");
  const reads = runs.mock.calls.length;
  await userEvent.click(
    within(dialog).getByRole("button", { name: "Start run" }),
  );
  await waitFor(() => expect(runs.mock.calls.length).toBe(reads + 1));
  expect(confirm).toHaveBeenCalledOnce();
});

it("stops a run, and shows a refusal as the service wrote it", async () => {
  const act = vi.fn<CloudPanelProps["act"]>(() =>
    Promise.resolve({
      status: "done",
      result: {
        ok: false,
        failure: { code: "refused", reason: "This run has ended. (409)" },
      },
    }),
  );
  setup({ act });
  await userEvent.click(await button("Stop Round totals"));
  expect(act).toHaveBeenCalledWith({ action: "stopCloudRun", runId: "r1" });
  expect((await screen.findByRole("alert")).textContent?.trim()).toBe(
    "This run has ended. (409)",
  );
});
