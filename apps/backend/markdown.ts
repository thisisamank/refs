import { Marked, type Token } from "marked";

export type ResolveRelative = (href: string, kind: "blob" | "raw") => string;

export function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);
}

export function renderMarkdown(source: string, resolveRelative?: ResolveRelative): string {
  const resolve = (href: string, kind: "blob" | "raw"): string => {
    if (href.startsWith("#") || /^(https?:|mailto:)/i.test(href)) return href;
    if (/^[a-z][a-z0-9+.-]*:/i.test(href) || href.startsWith("//")) return "#";
    return resolveRelative ? resolveRelative(href, kind) : href;
  };

  const markdown = new Marked({
    gfm: true,
    renderer: { html: ({ text }) => escapeHtml(text) },
    walkTokens: (token: Token) => {
      if (token.type === "link") token.href = resolve(token.href, "blob");
      if (token.type === "image") token.href = resolve(token.href, "raw");
    },
  });
  return markdown.parse(source, { async: false });
}
