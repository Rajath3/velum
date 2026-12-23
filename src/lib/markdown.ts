import { marked } from "marked";
import DOMPurify from "isomorphic-dompurify";
import TurndownService from "turndown";
import type { ReadingItem } from "@/types/reader";

function countWords(text: string): number {
  return text
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
}

export function createReadingItemFromMarkdown(
  rawInput: string,
  optionalTitle?: string,
  optionalSourceUrl?: string,
  uidPrefix?: string
): ReadingItem {
  const trimmed = rawInput.trim();
  const lines = trimmed.split(/\r?\n/);

  let title = optionalTitle?.trim() || "";
  let bodyMarkdown = trimmed;

  if (!title) {
    const firstNonEmptyIdx = lines.findIndex((l) => l.trim().length > 0);
    if (firstNonEmptyIdx !== -1) {
      const firstLine = lines[firstNonEmptyIdx].trim();
      if (firstLine.startsWith("# ")) {
        title = firstLine.replace(/^#+\s+/, "").trim();
        bodyMarkdown = lines
          .filter((_, idx) => idx !== firstNonEmptyIdx)
          .join("\n")
          .trim();
      } else {
        title =
          firstLine.length > 72
            ? `${firstLine.slice(0, 69).trim()}…`
            : firstLine;
      }
    }
  }

  if (!title) title = "Untitled Reading";

  const rawHtml = marked.parse(bodyMarkdown || trimmed, {
    gfm: true,
    breaks: true,
    async: false,
  }) as string;

  const cleanHtml = DOMPurify.sanitize(rawHtml, {
    ALLOWED_TAGS: [
      "p",
      "br",
      "h1",
      "h2",
      "h3",
      "h4",
      "h5",
      "h6",
      "blockquote",
      "ul",
      "ol",
      "li",
      "pre",
      "code",
      "em",
      "i",
      "strong",
      "b",
      "s",
      "del",
      "mark",
      "a",
      "img",
      "hr",
      "table",
      "thead",
      "tbody",
      "tr",
      "th",
      "td",
      "sup",
      "sub",
    ],
    ALLOWED_ATTR: ["href", "src", "alt", "title"],
    ALLOW_DATA_ATTR: false,
  });

  const plainText = cleanHtml.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  const wordCount = Math.max(1, countWords(plainText));
  const readTimeMinutes = Math.max(1, Math.round(wordCount / 225));
  const now = Date.now();

  let domain: string | undefined;
  if (optionalSourceUrl) {
    try {
      domain = new URL(optionalSourceUrl).hostname.replace(/^www\./, "");
    } catch {
      domain = undefined;
    }
  }

  const baseId = `md-${now}-${Math.random().toString(36).slice(2, 8)}`;
  return {
    id: uidPrefix ? `${uidPrefix}_${baseId}` : baseId,
    kind: "markdown",
    sourceUrl: optionalSourceUrl,
    domain: domain || "Pasted text",
    title,
    siteName: domain || "Pasted Markdown",
    publishedAt: new Date(now).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    }),
    excerpt: plainText.slice(0, 200),
    html: cleanHtml,
    rawMarkdown: trimmed,
    wordCount,
    readTimeMinutes,
    scrollProgress: 0,
    scrollY: 0,
    highlights: [],
    createdAt: now,
    lastOpenedAt: now,
  };
}

export function exportItemToMarkdown(
  item: ReadingItem,
  includeHighlights = true
): string {
  const parts: string[] = [];

  parts.push(`# ${item.title}`);

  const metaBits: string[] = [];
  if (item.author) metaBits.push(`By ${item.author}`);
  if (item.siteName) metaBits.push(item.siteName);
  if (item.publishedAt) metaBits.push(item.publishedAt);
  if (metaBits.length) parts.push(`*${metaBits.join(" · ")}*`);
  if (item.sourceUrl) parts.push(`Source: ${item.sourceUrl}`);

  parts.push("");

  if (item.kind === "xpost" && item.xpost) {
    const xp = item.xpost;
    parts.push(xp.paragraphs.join("\n\n"));
    if (xp.media.length) {
      parts.push("");
      for (const m of xp.media) {
        parts.push(m.type === "photo" ? `![${m.alt || "Media"}](${m.url})` : `[Video](${m.url})`);
      }
    }
    if (xp.quote) {
      parts.push("");
      parts.push(`> **${xp.quote.authorName}** (${xp.quote.authorHandle})`);
      for (const p of xp.quote.paragraphs) {
        parts.push(`> ${p}`);
      }
    }
  } else if (item.kind === "markdown" && item.rawMarkdown) {
    parts.push(item.rawMarkdown);
  } else if (item.html) {
    const td = new TurndownService({
      headingStyle: "atx",
      codeBlockStyle: "fenced",
      bulletListMarker: "-",
    });
    parts.push(td.turndown(item.html));
  } else if (item.excerpt) {
    parts.push(item.excerpt);
  }

  if (includeHighlights && item.highlights.length > 0) {
    parts.push("\n---\n\n## Highlights & Notes\n");
    for (const h of item.highlights) {
      parts.push(`> ${h.quote}`);
      if (h.note?.trim()) {
        parts.push(`\n*Note:* ${h.note.trim()}`);
      }
      parts.push("");
    }
  }

  return parts.join("\n").trim() + "\n";
}
