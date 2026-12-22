export type ThemeId =
  | "editorial"
  | "eink"
  | "swiss"
  | "sage"
  | "dusk"
  | "nocturnal";

export type FontId =
  | "editorial-serif"
  | "book-serif"
  | "swiss-sans"
  | "hyperlegible";

export interface ReaderSettings {
  theme: ThemeId;
  themeMode: "auto" | "manual";
  font: FontId;
  fontSize: number; // px: 15..24
  lineHeight: number; // 1.55..2.0
  measure: number; // ch: 56..74
  warmth: number; // 0..100
  focusMode: boolean;
}

export interface XMediaItem {
  type: "photo" | "video" | "gif";
  url: string;
  thumbnailUrl?: string;
  alt?: string;
  width?: number;
  height?: number;
}

export interface XQuotedPost {
  id: string;
  url: string;
  authorName: string;
  authorHandle: string;
  authorAvatar?: string;
  createdAt?: string;
  paragraphs: string[];
  media: XMediaItem[];
}

export interface XPostData {
  id: string;
  url: string;
  authorName: string;
  authorHandle: string;
  authorAvatar?: string;
  createdAt?: string;
  text: string;
  paragraphs: string[];
  media: XMediaItem[];
  quote?: XQuotedPost | null;
  articleTitle?: string;
  articleHtml?: string;
  sourceMethod: "fxtwitter" | "oembed" | "sample";
}

export interface HighlightItem {
  id: string;
  quote: string;
  note?: string;
  createdAt: number;
}

export interface ReadingItem {
  id: string;
  kind: "article" | "xpost" | "markdown" | "paywalled";
  sourceUrl?: string;
  domain?: string;
  title: string;
  author?: string;
  siteName?: string;
  publishedAt?: string;
  coverImage?: string;
  excerpt?: string;
  html?: string;
  rawMarkdown?: string;
  xpost?: XPostData;
  paywallReason?: string;
  wordCount: number;
  readTimeMinutes: number;
  scrollProgress: number; // 0..1
  scrollY: number;
  highlights: HighlightItem[];
  createdAt: number;
  lastOpenedAt: number;
}

export interface ExtractSuccessResponse {
  ok: true;
  item: Omit<
    ReadingItem,
    "id" | "scrollProgress" | "scrollY" | "highlights" | "createdAt" | "lastOpenedAt"
  >;
}

export interface ExtractErrorResponse {
  ok: false;
  error: string;
  code?: "INVALID_URL" | "BLOCKED_HOST" | "FETCH_FAILED" | "PARSE_FAILED";
}

export type ExtractResponse = ExtractSuccessResponse | ExtractErrorResponse;
