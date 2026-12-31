import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { AccountSwitcher } from "./AccountSwitcher";
import { HarnessPicker } from "./HarnessPicker";
import { TopBar } from "./TopBar";

it("names the unread count on the bell and opens the jobs", async () => {
  const onOpenJobs = vi.fn();
  render(<TopBar brand="Brand" jobsUnread={2} onOpenJobs={onOpenJobs} />);

  await userEvent.click(screen.getByRole("button", { name: "Jobs, 2 unread" }));
  expect(onOpenJobs).toHaveBeenCalledOnce();
});

it("shows no control that the host does not handle", () => {
  render(<TopBar brand="Brand" org="tallgrass" />);

  expect(screen.getByText("tallgrass")).toBeTruthy();
  expect(screen.queryAllByRole("button")).toEqual([]);
});

it("closes the open menu when another pill is pressed", async () => {
  const user = userEvent.setup();
  render(
    <TopBar brand="Brand">
      <AccountSwitcher kind="github" accounts={[]} onSelect={vi.fn()} />
      <HarnessPicker harnesses={[]} onSelect={vi.fn()} onCopy={vi.fn()} />
    </TopBar>,
  );

  await user.click(screen.getByRole("button", { name: /^GitHub account/ }));
  expect(screen.getByRole("menu", { name: "GitHub accounts" })).toBeTruthy();

  await user.click(screen.getByRole("button", { name: /^Harness/ }));
  expect(screen.getAllByRole("menu")).toEqual([
    screen.getByRole("menu", { name: "Harness" }),
  ]);
});
