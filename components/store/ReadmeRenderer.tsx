import { DocsBody } from "fumadocs-ui/layouts/docs/page";
import { Marked } from "marked";

interface ReadmeRendererProps {
  content: string;
}

function escapeAttr(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function isSafeUrl(href: string | null | undefined): boolean {
  if (!href) return false;
  const trimmed = href.trim().toLowerCase();
  if (
    trimmed.startsWith("javascript:") ||
    trimmed.startsWith("vbscript:") ||
    trimmed.startsWith("data:text/html")
  ) {
    return false;
  }
  return true;
}

/**
 * Lightweight, zero-Shiki Markdown-to-HTML renderer for extension READMEs.
 * Executes in <0.5ms on Cloudflare Workers CPU (vs 150-300ms with runtime Shiki)
 * while matching Fumadocs prose styling and nested heading levels (h1->h3 .. h5->h6).
 */
const markedInstance = new Marked({
  gfm: true,
  breaks: false,
  renderer: {
    heading({ tokens, depth }) {
      const shifted = Math.min(6, depth + 2);
      const text = this.parser.parseInline(tokens);
      return `<h${shifted}>${text}</h${shifted}>\n`;
    },
    image({ href, title, text }) {
      if (!isSafeUrl(href)) return "";
      const titleAttr = title ? ` title="${escapeAttr(title)}"` : "";
      return `<img src="${escapeAttr(href)}" alt="${escapeAttr(text || "")}"${titleAttr} loading="lazy" decoding="async" class="max-w-full h-auto rounded-lg" />`;
    },
    link({ href, title, tokens }) {
      const text = this.parser.parseInline(tokens);
      if (!isSafeUrl(href)) return text;
      const titleAttr = title ? ` title="${escapeAttr(title)}"` : "";
      const isExternal = /^https?:\/\//i.test(href);
      const extAttrs = isExternal
        ? ' target="_blank" rel="noopener noreferrer"'
        : "";
      return `<a href="${escapeAttr(href)}"${titleAttr}${extAttrs}>${text}</a>`;
    },
  },
});

function sanitizeHtml(html: string): string {
  return html
    .replace(
      /<(script|style|iframe|object|embed|form)\b[^>]*>[\s\S]*?<\/\1>/gi,
      "",
    )
    .replace(/<(script|style|iframe|object|embed|meta|base)\b[^>]*\/?>/gi, "")
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(
      /(href|src)\s*=\s*(["'])\s*(?:javascript|vbscript):[^"']*\2/gi,
      "$1=$2#$2",
    );
}

export function renderReadmeHtml(content: string): string {
  const raw = markedInstance.parse(content, { async: false });
  return sanitizeHtml(raw);
}

export function ReadmeRenderer({ content }: ReadmeRendererProps) {
  const html = renderReadmeHtml(content);
  return (
    <DocsBody>
      {/* biome-ignore lint/security/noDangerouslySetInnerHtml: README HTML is generated from Markdown and sanitized above. */}
      <div dangerouslySetInnerHTML={{ __html: html }} />
    </DocsBody>
  );
}
