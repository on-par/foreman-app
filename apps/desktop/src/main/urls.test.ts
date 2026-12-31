import { describe, expect, it } from "vitest";
import { isAllowedExternalUrl, isSameDocument } from "./urls";

describe("isAllowedExternalUrl", () => {
  it.each([
    ["https://github.com/tallgrass/app/pull/1", true],
    ["http://github.com/", false],
    ["file:///etc/hosts", false],
    ["javascript:alert(1)", false],
    ["https://github.com@example.com/", false],
    ["https://:pw@example.com/", false],
    ["not a url", false],
  ])("%s -> %s", (url, allowed) => {
    expect(isAllowedExternalUrl(url)).toBe(allowed);
  });
});

describe("isSameDocument", () => {
  const page = "file:///app/index.html";

  it.each([
    ["file:///app/index.html#/gallery", true],
    ["file:///app/index.html?x=1", true],
    ["file:///app/other.html", false],
    ["https://example.com/app/index.html", false],
    ["not a url", false],
  ])("%s -> %s", (url, same) => {
    expect(isSameDocument(url, page)).toBe(same);
  });
});
