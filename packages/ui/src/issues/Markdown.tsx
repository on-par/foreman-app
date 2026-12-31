import { Marked } from "marked";
import { useMemo } from "react";

/** Escapes text for HTML. Entities the author wrote stay as they are. */
const escape = (text: string) =>
  text
    .replace(/&(?!(#\d{1,7}|#x[\da-f]{1,6}|\w+);)/gi, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

/**
 * Only https without credentials, which is all the main process opens. Anything
 * else stays plain text.
 */
const link = (href: string, html: string) => {
  const url = /^https:\/\//i.test(href) && URL.parse(href);
  return url && !url.username && !url.password
    ? `<a href="${escape(href)}" target="_blank" rel="noreferrer">${html}</a>`
    : html;
};

/**
 * The body comes from strangers, so every renderer that could pass their text
 * through as HTML, or put a URL in it, is replaced here.
 */
const marked = new Marked({
  gfm: true,
  breaks: true,
  renderer: {
    // Shown as text. Comments are left out, as issue templates are full of them.
    html: ({ text }) => escape(text.replace(/<!--[\s\S]*?-->/g, "")),
    // Marked's own version trusts the text that follows a tag such as <pre>.
    text(token) {
      return "tokens" in token && token.tokens
        ? this.parser.parseInline(token.tokens)
        : escape(token.text);
    },
    link({ href, tokens }) {
      const hasImage = tokens.some(({ type }) => type === "image");
      return link(
        href,
        hasImage
          ? escape(this.parser.parseInline(tokens, this.parser.textRenderer))
          : this.parser.parseInline(tokens),
      );
    },
    // A link, so that opening an issue loads nothing from a stranger's server.
    image: ({ href, text }) => link(href, escape(text || href)),
  },
});

export function Markdown({ source }: { source: string }) {
  const html = useMemo(
    () => ({ __html: marked.parse(source, { async: false }) }),
    [source],
  );
  return <div className="fm-markdown" dangerouslySetInnerHTML={html} />;
}
