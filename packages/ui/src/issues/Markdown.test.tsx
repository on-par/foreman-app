import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Markdown } from "./Markdown";

const setup = (source: string) =>
  render(<Markdown source={source} />).container;

describe("Markdown", () => {
  it("renders headings, lists, code and web links", () => {
    setup(
      "### Story\n\n- one\n- `two`\n\n[guide](https://example.com/a?b=1&c=2)",
    );

    expect(screen.getByRole("heading", { name: "Story" })).toBeTruthy();
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
    expect(screen.getByText("two").tagName).toBe("CODE");
    expect(
      screen.getByRole("link", { name: "guide" }).getAttribute("href"),
    ).toBe("https://example.com/a?b=1&c=2");
  });

  it.each([
    ["a script block", "<script>window.pwned = true</script>"],
    ["a script inside a sentence", "hi <script>window.pwned = true</script>"],
    ["an event handler", '<img src="x" onerror="window.pwned = true">'],
    // Marked marks the text after <pre> as safe, and this tag never closes.
    ["an unclosed tag", "a <pre> <img src=x onerror=window.pwned=true //"],
    ["a tag in a code fence's language", '```"><img src=x>\ncode\n```'],
    ["a tag in an image's text", "![<img src=x onerror=alert(1)>](x)"],
  ])("shows %s as text, never as HTML", (_name, source) => {
    const container = setup(source);

    expect(container.querySelector("script, img, [onerror]")).toBeNull();
    expect("pwned" in window).toBe(false);
  });

  it("keeps the source of a script readable", () => {
    const container = setup("<script>alert(1)</script>");

    expect(container.textContent).toContain("<script>alert(1)</script>");
  });

  it.each([
    "[click](javascript:alert(1))",
    "[click](JaVaScRiPt:alert(1))",
    "[click](<  javascript:alert(1)>)",
    "[click](javascript&colon;alert(1))",
    "[click](&#106;avascript:alert(1))",
    "[click](vbscript:msgbox(1))",
    "[click](data:text/html;base64,PHNjcmlwdD4=)",
    "[click][ref]\n\n[ref]: javascript:alert(1)",
    "![click](javascript:alert(1))",
    "[click](http://example.com/)",
    "![click](http://example.com/chart.png)",
    "http://example.com/click",
    "<http://example.com/click>",
    "[click](https://someone@example.com/)",
    "[click](https://)",
  ])("shows %s as text without a link", (source) => {
    const container = setup(source);

    expect(container.querySelector("a, img, [href], [src]")).toBeNull();
    expect(container.textContent).toContain("click");
  });

  it("does not link a javascript autolink", () => {
    const container = setup("<javascript:alert(1)>");

    expect(container.querySelector("a")).toBeNull();
  });

  it("cannot be tricked into adding attributes to a link", () => {
    setup('[click](https://example.com/"onclick="alert(1) "t\\" onclick=x")');

    expect(document.querySelector("[onclick]")).toBeNull();
  });

  it("links an image instead of loading it", () => {
    const container = setup("![chart](https://example.com/chart.png)");

    expect(container.querySelector("img")).toBeNull();
    expect(
      screen.getByRole("link", { name: "chart" }).getAttribute("href"),
    ).toBe("https://example.com/chart.png");
  });

  it("keeps the target of a link around an image", () => {
    setup("[![build](https://example.com/b.svg)](https://example.com/ci)");

    expect(
      screen.getByRole("link", { name: "build" }).getAttribute("href"),
    ).toBe("https://example.com/ci");
  });

  it("hides the comments of an issue template", () => {
    const container = setup("<!-- Describe the bug -->\n\nIt breaks.");

    expect(container.textContent.trim()).toBe("It breaks.");
  });
});
