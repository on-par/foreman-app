import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ConnectPanel, type ConnectPanelProps } from "./ConnectPanel";

function setup(props: Partial<ConnectPanelProps> = {}) {
  const calls = {
    onAdopt: vi.fn(),
    onConnect: vi.fn(),
    onDetect: vi.fn(),
    onCopy: vi.fn(),
  };
  render(
    <ConnectPanel
      gh={{ installed: true, version: "2.108.0" }}
      step={{ name: "choose", isAdopting: false, ...calls }}
      failure={null}
      onDetect={calls.onDetect}
      onCopy={calls.onCopy}
      {...props}
    />,
  );
  return calls;
}
const button = (name: string) => screen.getByRole("button", { name });
const buttons = () =>
  screen.getAllByRole("button").map(({ textContent }) => textContent);

describe("ConnectPanel", () => {
  it("offers the existing login and a new one", async () => {
    const { onAdopt, onConnect } = setup();
    await userEvent.click(button("Use my existing gh login"));
    expect(onAdopt).toHaveBeenCalledOnce();
    expect(onConnect).not.toHaveBeenCalled();
    await userEvent.click(button("Connect"));
    expect(onConnect).toHaveBeenCalledOnce();
  });

  it("shows how to install a missing gh, and offers nothing else", async () => {
    const { onCopy, onDetect } = setup({
      gh: {
        installed: false,
        install: {
          command: "brew install gh",
          docsUrl: "https://cli.github.com",
        },
      },
    });
    expect(screen.getByText("brew install gh")).toBeTruthy();
    expect(
      screen.getByRole("link", { name: "Docs" }).getAttribute("href"),
    ).toBe("https://cli.github.com");
    expect(buttons()).toEqual(["Copy", "Check again"]);
    await userEvent.click(button("Copy"));
    expect(onCopy).toHaveBeenCalledWith("brew install gh");
    await userEvent.click(button("Check again"));
    expect(onDetect).toHaveBeenCalledOnce();
  });

  it("shows the one-time code and where to enter it", async () => {
    const onCancel = vi.fn();
    const code = {
      userCode: "AB12-CD34",
      url: "https://github.com/login/device",
    };
    const { onCopy } = setup({ step: { name: "waiting", code, onCancel } });
    expect(screen.getByText(code.url)).toBeTruthy();
    expect(
      screen.getByRole("link", { name: "Open GitHub" }).getAttribute("href"),
    ).toBe(code.url);
    await userEvent.click(button("Copy code"));
    expect(onCopy).toHaveBeenCalledWith("AB12-CD34");
    await userEvent.click(button("Cancel"));
    expect(onCancel).toHaveBeenCalledOnce();
  });

  it("can be cancelled before there is a code", async () => {
    const onCancel = vi.fn();
    setup({ step: { name: "waiting", code: null, onCancel } });
    await userEvent.click(button("Cancel"));
    expect(onCancel).toHaveBeenCalledOnce();
  });

  it("has one way back when the user is signed out", async () => {
    const onReconnect = vi.fn();
    setup({ step: { name: "reconnect", login: "mrivera", onReconnect } });
    expect(buttons()).toEqual(["Reconnect GitHub"]);
    await userEvent.click(button("Reconnect GitHub"));
    expect(onReconnect).toHaveBeenCalledOnce();
  });

  it("offers the terminal command when gh could not show a code", async () => {
    const { onCopy } = setup({ failure: "failed" });
    expect(screen.getByRole("alert")).toBeTruthy();
    await userEvent.click(button("Copy command"));
    expect(onCopy).toHaveBeenCalledWith(
      "gh auth login --web --scopes workflow",
    );
  });
});
