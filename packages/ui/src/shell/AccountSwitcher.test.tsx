import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { type Account, AccountSwitcher } from "./AccountSwitcher";

const accounts: Account[] = [
  { id: "a", label: "mrivera-dev", status: "connected", active: true },
  { id: "b", label: "mrivera-tallgrass", status: "connected", active: false },
  { id: "c", label: "m-rivera-labs", status: "expired", active: false },
];

const focused = (element: HTMLElement) =>
  waitFor(() => {
    expect(document.activeElement).toBe(element);
  });

describe.each(["github", "harnessLogin"] as const)("%s menu", (kind) => {
  it("moves with the arrow keys and selects with Enter", async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    render(
      <AccountSwitcher kind={kind} accounts={accounts} onSelect={onSelect} />,
    );
    const pill = screen.getByRole("button", { name: /mrivera-dev/ });

    pill.focus();
    await user.keyboard("{Enter}");
    const [first, second] = screen.getAllByRole("menuitemradio");
    await focused(first!);
    await user.keyboard("{ArrowDown}");
    await focused(second!);
    await user.keyboard("{Enter}");

    expect(onSelect).toHaveBeenCalledExactlyOnceWith("b");
    expect(screen.queryByRole("menu")).toBeNull();
    await focused(pill);
  });

  it("closes on Esc without selecting and returns to the pill", async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    render(
      <AccountSwitcher kind={kind} accounts={accounts} onSelect={onSelect} />,
    );
    const pill = screen.getByRole("button", { name: /mrivera-dev/ });

    pill.focus();
    await user.keyboard("{ArrowDown}");
    await focused(screen.getAllByRole("menuitemradio")[0]!);
    await user.keyboard("{Escape}");

    expect(screen.queryByRole("menu")).toBeNull();
    expect(onSelect).not.toHaveBeenCalled();
    await focused(pill);
  });

  it("checks only the active account and says which one has a problem", async () => {
    render(
      <AccountSwitcher kind={kind} accounts={accounts} onSelect={vi.fn()} />,
    );
    await userEvent.click(screen.getByRole("button", { name: /mrivera-dev/ }));

    const checked = screen.getAllByRole("menuitemradio", { checked: true });
    expect(checked.map((row) => row.textContent)).toEqual([
      expect.stringContaining("mrivera-dev"),
    ]);
    const problems = screen
      .getAllByRole("menuitemradio")
      .filter((row) => row.textContent.includes("Token expired"));
    expect(problems.map((row) => row.textContent)).toEqual([
      expect.stringContaining("m-rivera-labs"),
    ]);
  });
});

it("says on the pill when the active account needs a sign in", () => {
  render(
    <AccountSwitcher
      kind="harnessLogin"
      profile="tallgrass"
      accounts={[
        { id: "x", label: "Codex login", status: "signedOut", active: true },
      ]}
      onSelect={vi.fn()}
    />,
  );
  expect(
    screen.getByRole("button", {
      name: "Harness login: Codex login · tallgrass · Signed out",
    }),
  ).toBeTruthy();
});

it("shows None when no account is active", () => {
  render(<AccountSwitcher kind="github" accounts={[]} onSelect={vi.fn()} />);
  expect(
    screen.getByRole("button", { name: "GitHub account: None" }),
  ).toBeTruthy();
});

it("offers Add and Switch organization only when the host handles them", async () => {
  const user = userEvent.setup();
  const onAdd = vi.fn();
  const onSwitchOrg = vi.fn();
  const { rerender } = render(
    <AccountSwitcher kind="github" accounts={accounts} onSelect={vi.fn()} />,
  );
  const pill = screen.getByRole("button", { name: /mrivera-dev/ });
  await user.click(pill);
  expect(screen.queryAllByRole("menuitem")).toEqual([]);

  rerender(
    <AccountSwitcher
      kind="github"
      accounts={accounts}
      onSelect={vi.fn()}
      onAdd={onAdd}
      onSwitchOrg={onSwitchOrg}
    />,
  );
  await user.click(
    screen.getByRole("menuitem", { name: "Switch organization" }),
  );
  expect(onSwitchOrg).toHaveBeenCalledOnce();

  await user.click(pill);
  await user.click(
    screen.getByRole("menuitem", { name: "Add GitHub account" }),
  );
  expect(onAdd).toHaveBeenCalledOnce();
});
