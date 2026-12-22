import { Readability } from "@mozilla/readability";
import { parseHTML } from "linkedom";
import DOMPurify from "isomorphic-dompurify";
import { validateSafePublicUrl } from "./ssrf";
import type { ExtractSuccessResponse } from "@/types/reader";

const MAX_BYTES = 5 * 1024 * 1024; // 5MB
const MAX_REDIRECTS = 5;
const FETCH_TIMEOUT_MS = 12000;

const BROWSER_HEADERS: Record<string, string> = {
  "User-Agent":
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  Accept:
    "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
  "Accept-Language": "en-US,en;q=0.9",
  "Cache-Control": "no-cache",
};

interface ExtractedMeta {
  title?: string;
  description?: string;
  author?: string;
  siteName?: string;
  publishedAt?: string;
  coverImage?: string;
  isAccessibleForFree?: boolean;
}

function getMetaContent(
  doc: Document,
  selectors: string[]
): string | undefined {
  for (const sel of selectors) {
    const el = doc.querySelector(sel);
    const val = el?.getAttribute("content")?.trim();
    if (val) return val;
  }
  return undefined;
}

function extractJsonLdMeta(doc: Document): Partial<ExtractedMeta> {
  const result: Partial<ExtractedMeta> = {};
  const scripts = Array.from(
    doc.querySelectorAll('script[type="application/ld+json"]')
  );

  for (const script of scripts) {
    try {
      const raw = script.textContent?.trim();
      if (!raw) continue;
      const parsed = JSON.parse(raw);
      const nodes: Record<string, unknown>[] = Array.isArray(parsed)
        ? parsed
        : Array.isArray(parsed?.["@graph"])
          ? parsed["@graph"]
          : [parsed];

      for (const node of nodes) {
        if (!node || typeof node !== "object") continue;
        if (
          node.isAccessibleForFree === false ||
          node.isAccessibleForFree === "False" ||
          node.isAccessibleForFree === "false"
        ) {
          result.isAccessibleForFree = false;
        }
        if (!result.title && typeof node.headline === "string") {
          result.title = node.headline.trim();
        }
        if (!result.description && typeof node.description === "string") {
          result.description = node.description.trim();
        }
        if (!result.publishedAt && typeof node.datePublished === "string") {
          result.publishedAt = node.datePublished.trim();
        }
        if (!result.author && node.author) {
          if (typeof node.author === "string") {
            result.author = node.author.trim();
          } else if (
            Array.isArray(node.author) &&
            typeof (node.author[0] as Record<string, unknown>)?.name === "string"
          ) {
            result.author = String(
              (node.author[0] as Record<string, unknown>).name
            ).trim();
          } else if (
            typeof (node.author as Record<string, unknown>).name === "string"
          ) {
            result.author = String(
              (node.author as Record<string, unknown>).name
            ).trim();
          }
        }
      }
    } catch {
      // Ignore malformed JSON-LD blocks
    }
  }
  return result;
}

function resolveUrlSafe(raw: string | undefined, baseUrl: string): string | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.startsWith("data:") || trimmed.startsWith("javascript:")) {
    return undefined;
  }
  try {
    return new URL(trimmed, baseUrl).toString();
  } catch {
    return undefined;
  }
}

function extractPageMetadata(doc: Document, pageUrl: string): ExtractedMeta {
  const ld = extractJsonLdMeta(doc);

  const title =
    getMetaContent(doc, [
      'meta[property="og:title"]',
      'meta[name="twitter:title"]',
      'meta[name="title"]',
    ]) ||
    ld.title ||
    doc.querySelector("title")?.textContent?.trim();

  const description =
    getMetaContent(doc, [
      'meta[property="og:description"]',
      'meta[name="description"]',
      'meta[name="twitter:description"]',
    ]) || ld.description;

  const author =
    getMetaContent(doc, [
      'meta[name="author"]',
      'meta[property="article:author"]',
      'meta[name="byl"]',
    ]) || ld.author;

  const siteName = getMetaContent(doc, [
    'meta[property="og:site_name"]',
    'meta[name="application-name"]',
  ]);

  const publishedAt =
    getMetaContent(doc, [
      'meta[property="article:published_time"]',
      'meta[name="publish-date"]',
      'meta[name="date"]',
    ]) || ld.publishedAt;

  const coverRaw = getMetaContent(doc, [
    'meta[property="og:image"]',
    'meta[name="twitter:image"]',
  ]);
  const coverImage = resolveUrlSafe(coverRaw, pageUrl);

  return {
    title,
    description,
    author,
    siteName,
    publishedAt,
    coverImage,
    isAccessibleForFree: ld.isAccessibleForFree,
  };
}

function formatPublishedDate(raw?: string): string | undefined {
  if (!raw) return undefined;
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return undefined;
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function countWords(text: string): number {
  return text
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
}

function isBotOrChallengeHtml(html: string, title?: string): boolean {
  const t = (title || "").toLowerCase();
  if (
    t.includes("just a moment") ||
    t.includes("attention required") ||
    t.includes("access denied") ||
    t.includes("are you a robot") ||
    t.includes("human verification")
  ) {
    return true;
  }
  const lower = html.slice(0, 12000).toLowerCase();
  return (
    lower.includes("cf-browser-verification") ||
    lower.includes("challenge-platform") ||
    lower.includes("px-captcha")
  );
}

function hasPaywallDomSignals(doc: Document): boolean {
  const paywallSelectors = [
    '[class*="paywall"]',
    '[id*="paywall"]',
    '[data-testid*="paywall"]',
    '[class*="subscriber-only"]',
    '[class*="metered-content"]',
    '[class*="regwall"]',
  ];
  for (const sel of paywallSelectors) {
    if (doc.querySelector(sel)) return true;
  }
  const bodyText = (doc.body?.textContent || "").toLowerCase();
  const phrases = [
    "subscribe to continue reading",
    "already a subscriber? sign in",
    "this article is for subscribers only",
    "create a free account to continue reading",
    "become a member to read the rest",
    "member-only story",
  ];
  return phrases.some((p) => bodyText.includes(p));
}

async function fetchHtmlWithRedirects(startUrl: URL): Promise<{
  finalUrl: string;
  status: number;
  html: string;
  contentType: string;
}> {
  let currentUrl = startUrl;

  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

    let res: Response;
    try {
      res = await fetch(currentUrl.toString(), {
        method: "GET",
        headers: BROWSER_HEADERS,
        redirect: "manual",
        signal: controller.signal,
        cache: "no-store",
      });
    } finally {
      clearTimeout(timer);
    }

    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get("location");
      if (!location) break;
      const nextRaw = new URL(location, currentUrl).toString();
      currentUrl = await validateSafePublicUrl(nextRaw);
      continue;
    }

    const contentType = res.headers.get("content-type") || "";
    const reader = res.body?.getReader();
    const chunks: Uint8Array[] = [];
    let total = 0;

    if (reader) {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          total += value.byteLength;
          if (total > MAX_BYTES) {
            reader.cancel().catch(() => {});
            break;
          }
          chunks.push(value);
        }
      }
    }

    const combined = new Uint8Array(total > MAX_BYTES ? MAX_BYTES : total);
    let offset = 0;
    for (const chunk of chunks) {
      const remaining = combined.byteLength - offset;
      if (remaining <= 0) break;
      combined.set(chunk.subarray(0, remaining), offset);
      offset += Math.min(chunk.byteLength, remaining);
    }

    const html = new TextDecoder("utf-8", { fatal: false }).decode(combined);
    return {
      finalUrl: currentUrl.toString(),
      status: res.status,
      html,
      contentType,
    };
  }

  throw new Error("Too many redirects while fetching this link.");
}

function prepareDocumentForReadability(doc: Document, baseUrl: string): void {
  // Promote lazy-loaded images and resolve relative URLs
  doc.querySelectorAll("img").forEach((img) => {
    const lazySrc =
      img.getAttribute("data-src") ||
      img.getAttribute("data-lazy-src") ||
      img.getAttribute("data-original") ||
      img.getAttribute("data-actualsrc");
    if (lazySrc && (!img.getAttribute("src") || img.getAttribute("src")?.startsWith("data:"))) {
      img.setAttribute("src", lazySrc);
    }
    const src = img.getAttribute("src");
    const resolved = resolveUrlSafe(src || undefined, baseUrl);
    if (resolved) {
      img.setAttribute("src", resolved);
    }
    img.removeAttribute("srcset");
    img.removeAttribute("data-srcset");
  });

  doc.querySelectorAll("a").forEach((a) => {
    const href = a.getAttribute("href");
    const resolved = resolveUrlSafe(href || undefined, baseUrl);
    if (resolved) {
      a.setAttribute("href", resolved);
    }
  });
}

function sanitizeArticleHtml(rawHtml: string, baseUrl: string): string {
  const clean = DOMPurify.sanitize(rawHtml, {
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
      "u",
      "s",
      "del",
      "mark",
      "a",
      "img",
      "figure",
      "figcaption",
      "hr",
      "table",
      "thead",
      "tbody",
      "tr",
      "th",
      "td",
      "sup",
      "sub",
      "dl",
      "dt",
      "dd",
      "cite",
      "abbr",
    ],
    ALLOWED_ATTR: ["href", "src", "alt", "title", "colspan", "rowspan"],
    ALLOW_DATA_ATTR: false,
  });

  const { document } = parseHTML(`<div id="velum-root">${clean}</div>`);
  const root = document.getElementById("velum-root");
  if (!root) return clean;

  // Harden links & images
  root.querySelectorAll("a").forEach((a) => {
    const resolved = resolveUrlSafe(a.getAttribute("href") || undefined, baseUrl);
    if (resolved) {
      a.setAttribute("href", resolved);
      a.setAttribute("target", "_blank");
      a.setAttribute("rel", "noopener noreferrer");
    } else {
      a.removeAttribute("href");
    }
  });

  root.querySelectorAll("img").forEach((img) => {
    const resolved = resolveUrlSafe(img.getAttribute("src") || undefined, baseUrl);
    if (!resolved) {
      img.remove();
      return;
    }
    img.setAttribute("src", resolved);
    img.setAttribute("loading", "lazy");
    img.setAttribute("decoding", "async");
  });

  // Remove empty paragraphs
  root.querySelectorAll("p").forEach((p) => {
    if (!p.textContent?.trim() && !p.querySelector("img")) {
      p.remove();
    }
  });

  return root.innerHTML;
}

export async function extractWebArticle(
  validatedUrl: URL
): Promise<ExtractSuccessResponse["item"]> {
  const { finalUrl, status, html, contentType } =
    await fetchHtmlWithRedirects(validatedUrl);
  const finalParsed = new URL(finalUrl);
  const domain = finalParsed.hostname.replace(/^www\./, "");

  if (
    contentType &&
    !contentType.includes("text/html") &&
    !contentType.includes("application/xhtml") &&
    !contentType.includes("text/plain")
  ) {
    throw new Error(
      `This link points to a ${contentType.split(";")[0]} file rather than a readable web article.`
    );
  }

  const { document } = parseHTML(html || "<html><body></body></html>");
  const meta = extractPageMetadata(document, finalUrl);
  const formattedDate = formatPublishedDate(meta.publishedAt);

  // Paywall / restricted HTTP statuses or bot gate
  const isHttpBlocked =
    status === 401 || status === 402 || status === 403 || status === 429 || status === 451;
  const isChallenge = isBotOrChallengeHtml(html, meta.title);

  if (isHttpBlocked || isChallenge) {
    const reason =
      status === 402
        ? "This article is behind a subscriber paywall."
        : isChallenge
          ? "This publisher restricts automated readers (paywall or verification gate)."
          : "This publisher requires a subscription or sign-in to read the full text.";

    const summary = meta.description || undefined;
    const summaryWords = summary ? countWords(summary) : 0;

    return {
      kind: "paywalled",
      sourceUrl: finalUrl,
      domain,
      title: meta.title || domain,
      author: meta.author,
      siteName: meta.siteName || domain,
      publishedAt: formattedDate,
      coverImage: meta.coverImage,
      excerpt: summary,
      paywallReason: reason,
      wordCount: summaryWords,
      readTimeMinutes: Math.max(1, Math.round(summaryWords / 225)),
    };
  }

  if (status >= 400) {
    throw new Error(`Could not load this page (HTTP ${status}).`);
  }

  const paywallMarkerFound =
    meta.isAccessibleForFree === false || hasPaywallDomSignals(document);

  prepareDocumentForReadability(document, finalUrl);
  const reader = new Readability(document, { charThreshold: 120 });
  const parsed = reader.parse();

  const cleanHtml = parsed?.content
    ? sanitizeArticleHtml(parsed.content, finalUrl)
    : "";
  const plainText = (parsed?.textContent || "").trim();
  const wordCount = countWords(plainText);

  // If marked paywalled and extracted body is tiny/truncated, present calm Paywall Notice + Metadata/Summary
  if (
    (meta.isAccessibleForFree === false && wordCount < 280) ||
    (paywallMarkerFound && wordCount < 180) ||
    (!parsed && wordCount < 40)
  ) {
    const summary = meta.description || parsed?.excerpt || plainText.slice(0, 420) || undefined;
    const summaryWords = summary ? countWords(summary) : 0;
    return {
      kind: "paywalled",
      sourceUrl: finalUrl,
      domain,
      title: parsed?.title || meta.title || domain,
      author: parsed?.byline || meta.author,
      siteName: parsed?.siteName || meta.siteName || domain,
      publishedAt: formattedDate,
      coverImage: meta.coverImage,
      excerpt: summary,
      paywallReason:
        "This article appears to be under a paywall or subscriber gate. Here is the publicly available summary.",
      wordCount: summaryWords,
      readTimeMinutes: Math.max(1, Math.round(summaryWords / 225)),
    };
  }

  const finalTitle = parsed?.title?.trim() || meta.title || domain;
  const finalAuthor = parsed?.byline?.trim() || meta.author;
  const finalSite = parsed?.siteName?.trim() || meta.siteName || domain;
  const excerpt =
    parsed?.excerpt?.trim() ||
    meta.description ||
    plainText.slice(0, 200).trim();

  return {
    kind: "article",
    sourceUrl: finalUrl,
    domain,
    title: finalTitle,
    author: finalAuthor,
    siteName: finalSite,
    publishedAt: formattedDate,
    coverImage: meta.coverImage,
    excerpt,
    html: cleanHtml,
    wordCount,
    readTimeMinutes: Math.max(1, Math.round(wordCount / 225)),
  };
}
