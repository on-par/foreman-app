import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { ViewSwitch } from "./ViewSwitch";

it("calls back with the view that was picked", async () => {
  const onChange = vi.fn();
  render(<ViewSwitch view="pullRequests" onChange={onChange} />);

  await userEvent.click(screen.getByRole("button", { name: "Issues" }));
  expect(onChange).toHaveBeenCalledExactlyOnceWith("issues");
});
