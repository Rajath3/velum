import { parseHTML } from "linkedom";
import DOMPurify from "isomorphic-dompurify";
import type {
  ExtractSuccessResponse,
  XMediaItem,
  XPostData,
  XQuotedPost,
} from "@/types/reader";

const X_HOSTS = new Set([
  "x.com",
  "www.x.com",
  "mobile.x.com",
  "twitter.com",
  "www.twitter.com",
  "mobile.twitter.com",
  "fxtwitter.com",
  "www.fxtwitter.com",
  "vxtwitter.com",
  "fixupx.com",
]);

export interface ParsedXUrl {
  user: string;
  id: string;
  canonicalUrl: string;
}

export function parseXStatusUrl(url: URL): ParsedXUrl | null {
  const host = url.hostname.toLowerCase();
  if (!X_HOSTS.has(host)) return null;

  // Match /:user/status/:id or /i/web/status/:id or /i/status/:id
  const segments = url.pathname.split("/").filter(Boolean);
  const statusIdx = segments.findIndex(
    (s) => s.toLowerCase() === "status" || s.toLowerCase() === "statuses"
  );
  if (statusIdx === -1 || !segments[statusIdx + 1]) return null;

  const idMatch = segments[statusIdx + 1].match(/^(\d{5,25})$/);
  if (!idMatch) return null;

  const id = idMatch[1];
  const maybeUser = statusIdx >= 1 ? segments[statusIdx - 1] : "i";
  const user =
    maybeUser === "web" || maybeUser === "i" ? "i" : maybeUser.replace(/^@/, "");

  const canonicalUrl =
    user === "i"
      ? `https://x.com/i/status/${id}`
      : `https://x.com/${user}/status/${id}`;

  return { user, id, canonicalUrl };
}

interface FxPhoto {
  url?: string;
  altText?: string;
  width?: number;
  height?: number;
}

interface FxVideo {
  url?: string;
  thumbnail_url?: string;
  type?: string;
  width?: number;
  height?: number;
}

interface FxTweet {
  id?: string;
  url?: string;
  text?: string;
  created_at?: string;
  author?: {
    name?: string;
    screen_name?: string;
    avatar_url?: string;
  };
  media?: {
    photos?: FxPhoto[];
    videos?: FxVideo[];
    all?: Array<{
      type?: string;
      url?: string;
      thumbnail_url?: string;
      altText?: string;
      width?: number;
      height?: number;
    }>;
  };
  quote?: FxTweet;
  article?: {
    title?: string;
    preview_text?: string;
    content?: {
      blocks?: Array<{
        type?: string;
        text?: string;
      }>;
    };
  };
}

function cleanTweetParagraphs(rawText: string, hasMedia: boolean): string[] {
  let text = (rawText || "").replace(/\r\n/g, "\n").trim();
  if (hasMedia) {
    // Strip trailing bare t.co links that point to attached photos/videos
    text = text.replace(/\s*https?:\/\/t\.co\/[A-Za-z0-9]+\s*$/g, "").trim();
  }
  if (!text) return [];
  return text
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);
}

function extractMedia(media?: FxTweet["media"]): XMediaItem[] {
  if (!media) return [];
  const items: XMediaItem[] = [];

  if (Array.isArray(media.all) && media.all.length > 0) {
    for (const m of media.all) {
      if (!m.url) continue;
      if (m.type === "video" || m.type === "gif") {
        items.push({
          type: m.type === "gif" ? "gif" : "video",
          url: m.url,
          thumbnailUrl: m.thumbnail_url,
          width: m.width,
          height: m.height,
        });
      } else {
        items.push({
          type: "photo",
          url: m.url,
          alt: m.altText || undefined,
          width: m.width,
          height: m.height,
        });
      }
    }
    return items;
  }

  for (const p of media.photos ?? []) {
    if (!p.url) continue;
    items.push({
      type: "photo",
      url: p.url,
      alt: p.altText || undefined,
      width: p.width,
      height: p.height,
    });
  }
  for (const v of media.videos ?? []) {
    if (!v.url) continue;
    items.push({
      type: v.type === "gif" ? "gif" : "video",
      url: v.url,
      thumbnailUrl: v.thumbnail_url,
      width: v.width,
      height: v.height,
    });
  }
  return items;
}

function formatXDate(raw?: string): string | undefined {
  if (!raw) return undefined;
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return raw;
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function buildXArticleHtml(article?: FxTweet["article"]): string | undefined {
  const blocks = article?.content?.blocks;
  if (!Array.isArray(blocks) || blocks.length === 0) return undefined;

  const htmlParts: string[] = [];
  for (const block of blocks) {
    const text = (block.text || "").trim();
    if (!text) continue;
    const escaped = text
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");

    if (block.type === "header-one" || block.type === "header-two") {
      htmlParts.push(`<h2>${escaped}</h2>`);
    } else if (block.type === "header-three") {
      htmlParts.push(`<h3>${escaped}</h3>`);
    } else if (block.type === "blockquote") {
      htmlParts.push(`<blockquote><p>${escaped}</p></blockquote>`);
    } else {
      htmlParts.push(`<p>${escaped}</p>`);
    }
  }
  if (!htmlParts.length) return undefined;
  return DOMPurify.sanitize(htmlParts.join("\n"));
}

function countWords(text: string): number {
  return text
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
}

async function fetchViaFxTwitter(parsed: ParsedXUrl): Promise<XPostData | null> {
  const apiUrl = `https://api.fxtwitter.com/${encodeURIComponent(parsed.user)}/status/${encodeURIComponent(parsed.id)}`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 9000);

  try {
    const res = await fetch(apiUrl, {
      signal: controller.signal,
      headers: {
        "User-Agent": "VelumReader/1.0 (+editorial-reader)",
        Accept: "application/json",
      },
      cache: "no-store",
    });

    if (!res.ok) return null;
    const data = (await res.json()) as { code?: number; tweet?: FxTweet };
    const tweet = data?.tweet;
    if (!tweet) return null;

    const media = extractMedia(tweet.media);
    const paragraphs = cleanTweetParagraphs(tweet.text || "", media.length > 0);
    const authorName = tweet.author?.name || "X Author";
    const authorHandle = tweet.author?.screen_name
      ? `@${tweet.author.screen_name.replace(/^@/, "")}`
      : parsed.user !== "i"
        ? `@${parsed.user}`
        : "@x";

    let quote: XQuotedPost | null = null;
    if (tweet.quote) {
      const qMedia = extractMedia(tweet.quote.media);
      const qParagraphs = cleanTweetParagraphs(
        tweet.quote.text || "",
        qMedia.length > 0
      );
      const qHandle = tweet.quote.author?.screen_name
        ? `@${tweet.quote.author.screen_name.replace(/^@/, "")}`
        : "@x";
      quote = {
        id: tweet.quote.id || "",
        url:
          tweet.quote.url ||
          (tweet.quote.author?.screen_name && tweet.quote.id
            ? `https://x.com/${tweet.quote.author.screen_name}/status/${tweet.quote.id}`
            : parsed.canonicalUrl),
        authorName: tweet.quote.author?.name || "Quoted Author",
        authorHandle: qHandle,
        authorAvatar: tweet.quote.author?.avatar_url,
        createdAt: formatXDate(tweet.quote.created_at),
        paragraphs: qParagraphs,
        media: qMedia,
      };
    }

    const articleHtml = buildXArticleHtml(tweet.article);
    const fullText = paragraphs.join("\n\n");

    return {
      id: tweet.id || parsed.id,
      url: tweet.url || parsed.canonicalUrl,
      authorName,
      authorHandle,
      authorAvatar: tweet.author?.avatar_url,
      createdAt: formatXDate(tweet.created_at),
      text: fullText,
      paragraphs,
      media,
      quote,
      articleTitle: tweet.article?.title || undefined,
      articleHtml,
      sourceMethod: "fxtwitter",
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

async function fetchViaOEmbed(parsed: ParsedXUrl): Promise<XPostData | null> {
  const oembedUrl = `https://publish.twitter.com/oembed?url=${encodeURIComponent(
    parsed.canonicalUrl
  )}&omit_script=true&dnt=true`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);

  try {
    const res = await fetch(oembedUrl, {
      signal: controller.signal,
      headers: {
        "User-Agent": "VelumReader/1.0",
        Accept: "application/json",
      },
      cache: "no-store",
    });
    if (!res.ok) return null;

    const data = (await res.json()) as {
      author_name?: string;
      author_url?: string;
      html?: string;
    };
    if (!data?.html) return null;

    const { document } = parseHTML(data.html);
    const p = document.querySelector("blockquote p");
    // Preserve line breaks inside oEmbed <p>
    let rawText = "";
    if (p) {
      p.querySelectorAll("br").forEach((br) => br.replaceWith("\n"));
      rawText = p.textContent || "";
    }
    const paragraphs = cleanTweetParagraphs(rawText, false);

    // Date is usually in the last anchor inside blockquote
    const anchors = Array.from(document.querySelectorAll("blockquote a"));
    const lastAnchorText = anchors[anchors.length - 1]?.textContent?.trim();

    let handle = parsed.user !== "i" ? `@${parsed.user}` : "@x";
    if (data.author_url) {
      try {
        const aUrl = new URL(data.author_url);
        const seg = aUrl.pathname.split("/").filter(Boolean)[0];
        if (seg) handle = `@${seg}`;
      } catch {
        // ignore
      }
    }

    return {
      id: parsed.id,
      url: parsed.canonicalUrl,
      authorName: data.author_name || "X Author",
      authorHandle: handle,
      createdAt: formatXDate(lastAnchorText),
      text: paragraphs.join("\n\n"),
      paragraphs,
      media: [],
      quote: null,
      sourceMethod: "oembed",
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

export async function extractXPost(
  parsed: ParsedXUrl
): Promise<ExtractSuccessResponse["item"]> {
  const xpost =
    (await fetchViaFxTwitter(parsed)) ?? (await fetchViaOEmbed(parsed));

  if (!xpost) {
    throw new Error(
      "Could not fetch this X post right now. It may be private, deleted, or temporarily restricted."
    );
  }

  const combinedText = [
    xpost.articleTitle || "",
    xpost.text,
    xpost.quote?.paragraphs.join(" ") || "",
  ].join(" ");
  const wordCount = Math.max(1, countWords(combinedText));
  const readTimeMinutes = Math.max(1, Math.round(wordCount / 225));

  const titleSource =
    xpost.articleTitle ||
    (xpost.paragraphs[0]
      ? xpost.paragraphs[0].length > 78
        ? `${xpost.paragraphs[0].slice(0, 75).trim()}…`
        : xpost.paragraphs[0]
      : `Post by ${xpost.authorName}`);

  return {
    kind: "xpost",
    sourceUrl: xpost.url,
    domain: "x.com",
    title: titleSource,
    author: `${xpost.authorName} (${xpost.authorHandle})`,
    siteName: "X",
    publishedAt: xpost.createdAt,
    excerpt: xpost.paragraphs[0]?.slice(0, 200),
    xpost,
    wordCount,
    readTimeMinutes,
  };
}
