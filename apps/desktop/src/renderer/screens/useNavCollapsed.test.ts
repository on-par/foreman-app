import { describe, expect, it } from "vitest";
import { readNavCollapsed, writeNavCollapsed } from "./useNavCollapsed";

function setup() {
  const lines: string[] = [];
  const blocked = (): Storage => {
    throw Object.assign(new Error("private detail"), { code: "BLOCKED" });
  };
  return {
    lines,
    blocked,
    log: (level: string, id: string, code: string) =>
      lines.push(`${level} ${id} ${code}`),
  };
}

describe("navigation state when storage is blocked", () => {
  it("starts collapsed and logs why", () => {
    const { blocked, log, lines } = setup();
    expect(readNavCollapsed(blocked, log)).toBe(true);
    expect(lines).toEqual(["warn nav.read BLOCKED"]);
  });

  it("still toggles, and logs that the choice was not saved", () => {
    const { blocked, log, lines } = setup();
    writeNavCollapsed(blocked, log, false);
    expect(lines).toEqual(["warn nav.write BLOCKED"]);
  });
});
