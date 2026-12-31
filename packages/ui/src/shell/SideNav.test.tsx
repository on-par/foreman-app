import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { expect, it, vi } from "vitest";
import { SideNav } from "./SideNav";

function StatefulNav({ onToggle }: { onToggle: () => void }) {
  const [collapsed, setCollapsed] = useState(true);
  return (
    <SideNav
      collapsed={collapsed}
      onToggle={() => {
        onToggle();
        setCollapsed(!collapsed);
      }}
      current="pullRequests"
      onOpen={{ pullRequests: vi.fn(), issues: vi.fn() }}
    />
  );
}

it("calls back from the toggle, flips its name and keeps focus on it", async () => {
  const user = userEvent.setup();
  const onToggle = vi.fn();
  render(<StatefulNav onToggle={onToggle} />);

  await user.tab();
  expect(document.activeElement).toBe(
    screen.getByRole("button", { name: "Expand navigation" }),
  );
  await user.keyboard("{Enter}");
  expect(document.activeElement).toBe(
    screen.getByRole("button", { name: "Collapse navigation" }),
  );
  await user.keyboard("{Enter}");
  expect(screen.getByRole("button", { name: "Expand navigation" })).toBe(
    document.activeElement,
  );
  expect(onToggle).toHaveBeenCalledTimes(2);
});

it("shows only the items the host can open, and opens the one clicked", async () => {
  const user = userEvent.setup();
  const pullRequests = vi.fn();
  const issues = vi.fn();
  render(
    <SideNav
      onToggle={vi.fn()}
      current="pullRequests"
      onOpen={{ pullRequests, issues }}
    />,
  );

  expect(screen.queryByRole("button", { name: "Runs" })).toBeNull();
  await user.click(screen.getByRole("button", { name: "Issues" }));
  expect(issues).toHaveBeenCalledOnce();
  expect(pullRequests).not.toHaveBeenCalled();
});
