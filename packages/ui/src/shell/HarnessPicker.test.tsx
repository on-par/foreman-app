import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { type Harness, HarnessPicker } from "./HarnessPicker";

const harnesses: Harness[] = [
  { id: "codex", name: "Codex", state: "ready" },
  { id: "copilot", name: "Copilot", state: "signinUnknown" },
  {
    id: "pi",
    name: "Pi",
    state: "notInstalled",
    install: { command: "install-pi", docsUrl: "https://example.com/pi" },
  },
  {
    id: "grok",
    name: "Grok Build",
    state: "notInstalled",
    install: { docsUrl: "https://example.com/grok" },
  },
];

const focused = (element: HTMLElement) =>
  waitFor(() => {
    expect(document.activeElement).toBe(element);
  });

function setup() {
  const onSelect = vi.fn();
  const onCopy = vi.fn();
  render(
    <HarnessPicker harnesses={harnesses} onSelect={onSelect} onCopy={onCopy} />,
  );
  return {
    user: userEvent.setup(),
    onSelect,
    onCopy,
    pill: screen.getByRole("button", { name: "Harness: Codex" }),
  };
}

it("checks Codex by default and selects another harness by keyboard", async () => {
  const { user, onSelect, pill } = setup();

  pill.focus();
  await user.keyboard("{Enter}");
  await focused(screen.getByRole("menuitemradio", { checked: true }));
  expect(document.activeElement?.textContent).toContain("Codex");
  await user.keyboard("{ArrowDown}");
  await focused(screen.getByRole("menuitemradio", { name: /Copilot/ }));
  await user.keyboard("{Enter}");

  expect(onSelect).toHaveBeenCalledExactlyOnceWith("copilot");
  expect(screen.queryByRole("menu")).toBeNull();
  await focused(pill);
});

it("opens install steps instead of selecting a missing harness", async () => {
  const { user, onSelect, onCopy, pill } = setup();

  pill.focus();
  await user.keyboard("{Enter}");
  await focused(screen.getByRole("menuitemradio", { name: /Codex/ }));
  await user.keyboard("{ArrowDown}{ArrowDown}");
  await focused(screen.getByRole("menuitem", { name: /Pi.*Install/ }));
  await user.keyboard("{Enter}");

  expect(screen.getByRole("region", { name: "Install Pi" })).toBeTruthy();
  expect(onSelect).not.toHaveBeenCalled();
  await focused(screen.getByRole("button", { name: "Copy" }));
  await user.keyboard("{Enter}");
  expect(onCopy).toHaveBeenCalledExactlyOnceWith("install-pi");

  await user.keyboard("{Escape}");
  expect(screen.queryByRole("menu")).toBeNull();
  await focused(pill);
});

it("copies the docs link when there is no install command", async () => {
  const { user, onCopy, pill } = setup();

  await user.click(pill);
  await user.click(screen.getByRole("menuitem", { name: /Grok Build/ }));
  await user.click(screen.getByRole("button", { name: "Copy" }));

  expect(onCopy).toHaveBeenCalledExactlyOnceWith("https://example.com/grok");
  expect(screen.getByRole("link", { name: "Docs" }).getAttribute("href")).toBe(
    "https://example.com/grok",
  );
});
