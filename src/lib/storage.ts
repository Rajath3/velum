import type { ReaderSettings, ReadingItem } from "@/types/reader";
import { DEFAULT_SETTINGS } from "./themes";

const DB_NAME = "velum-library-db";
const DB_VERSION = 1;
const STORE_NAME = "items";
const FALLBACK_ITEMS_KEY = "velum-items-fallback-v1";
export const SETTINGS_KEY = "velum-settings-v1";

function openDatabase(): Promise<IDBDatabase | null> {
  if (typeof window === "undefined" || !("indexedDB" in window)) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          const store = db.createObjectStore(STORE_NAME, { keyPath: "id" });
          store.createIndex("lastOpenedAt", "lastOpenedAt", { unique: false });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function readFallbackItems(): ReadingItem[] {
  try {
    const raw = localStorage.getItem(FALLBACK_ITEMS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeFallbackItems(items: ReadingItem[]): void {
  try {
    localStorage.setItem(FALLBACK_ITEMS_KEY, JSON.stringify(items));
  } catch {
    // ignore storage quota errors
  }
}

export async function getAllReadingItems(): Promise<ReadingItem[]> {
  const db = await openDatabase();
  if (!db) {
    return readFallbackItems().sort((a, b) => b.lastOpenedAt - a.lastOpenedAt);
  }
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, "readonly");
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        const items = (req.result as ReadingItem[]) || [];
        items.sort((a, b) => b.lastOpenedAt - a.lastOpenedAt);
        resolve(items);
      };
      req.onerror = () => resolve(readFallbackItems());
    } catch {
      resolve(readFallbackItems());
    }
  });
}

export async function saveReadingItem(item: ReadingItem): Promise<void> {
  const db = await openDatabase();
  if (!db) {
    const list = readFallbackItems().filter((i) => i.id !== item.id);
    list.unshift(item);
    writeFallbackItems(list);
    return;
  }
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).put(item);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function deleteReadingItem(id: string): Promise<void> {
  const db = await openDatabase();
  if (!db) {
    const list = readFallbackItems().filter((i) => i.id !== id);
    writeFallbackItems(list);
    return;
  }
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export function loadSettings(): ReaderSettings {
  if (typeof window === "undefined") return DEFAULT_SETTINGS;
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    const prefersDark =
      window.matchMedia &&
      window.matchMedia("(prefers-color-scheme: dark)").matches;
    const autoTheme = prefersDark ? "nocturnal" : "editorial";

    if (!raw) {
      return { ...DEFAULT_SETTINGS, theme: autoTheme, themeMode: "auto" };
    }
    const parsed = JSON.parse(raw) as Partial<ReaderSettings>;
    const themeMode = parsed.themeMode === "manual" ? "manual" : "auto";
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
      themeMode,
      theme: themeMode === "auto" ? autoTheme : parsed.theme ?? autoTheme,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function persistSettings(settings: ReaderSettings): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // ignore
  }
}

export function createSampleArticle(uidPrefix?: string): ReadingItem {
  const now = Date.now();
  return {
    id: uidPrefix
      ? `${uidPrefix}_sample-article-quiet-attention`
      : "sample-article-quiet-attention",
    kind: "article",
    domain: "stillness.press",
    siteName: "Stillness Press",
    title: "The Architecture of Quiet Attention",
    author: "Elena Vance",
    publishedAt: "Dec 18, 2026",
    excerpt:
      "Good typography disappears the moment you begin to read. Your eyes stop negotiating with glaring contrast, cramped margins, and jittering sidebars.",
    html: `
      <p>Good typography disappears the moment you begin to read. Your eyes stop negotiating with glaring contrast, cramped margins, and jittering sidebars—and instead settle into a steady, unhurried rhythm across the line.</p>
      <p>Most websites treat text as a vehicle for everything around it: sticky banners, floating share bars, recommendation carousels, and stark white backgrounds radiating at full monitor brightness. Even a brilliant essay becomes exhausting when the room it sits in refuses to be quiet.</p>
      <h2>Why Paper Still Feels Effortless</h2>
      <p>Printed pages rarely use pure black ink on glaring bleached white. Natural paper reflects warm ambient light, softening the contrast between glyph and surface so the eye avoids halation—that subtle shimmering glow you notice when reading stark white text on a pitch-black screen late at night.</p>
      <blockquote><p>A calm page is not empty—it is generous. Every pixel of margin is permission to think.</p></blockquote>
      <p>Line length matters just as much as color. Classic typographers noticed centuries ago that the human eye tracks effortlessly across roughly sixty to seventy characters per line. Too wide, and you lose your place swinging back to the left margin; too narrow, and your reading rhythm shatters into choppy fragments.</p>
      <h3>Designing for Long, Restful Reading</h3>
      <p>Try experimenting with the controls in the top-right corner of Velum right now:</p>
      <ul>
        <li>Press <code>t</code> to cycle through all six calibrated low-glare themes—from Warm Editorial Paper and Soft E-Ink to Nocturnal Studio.</li>
        <li>Press <code>f</code> to turn on <strong>Focus Mode</strong>, gently dimming surrounding paragraphs so your eyes stay anchored to one thought at a time.</li>
        <li>Select any sentence on this page to save a local highlight or jot down a margin note.</li>
      </ul>
      <p>Whether you drop a four-thousand-word essay, a short note from X, or pasted Markdown from a newsletter, the vessel shapes how deeply you absorb it. Strip away the counters and noise, and reading becomes natural again.</p>
    `,
    wordCount: 315,
    readTimeMinutes: 2,
    scrollProgress: 0,
    scrollY: 0,
    highlights: [],
    createdAt: now,
    lastOpenedAt: now,
  };
}

export function createSampleXPost(uidPrefix?: string): ReadingItem {
  const now = Date.now();
  return {
    id: uidPrefix
      ? `${uidPrefix}_sample-xpost-calm-reading`
      : "sample-xpost-calm-reading",
    kind: "xpost",
    sourceUrl: "https://x.com/mayakulkarni/status/1869420011223344556",
    domain: "x.com",
    siteName: "X",
    title: "Switched my evening reading from glaring feeds to warm paper tones…",
    author: "Maya Kulkarni (@mayakulkarni)",
    publishedAt: "Dec 19, 2026",
    excerpt:
      "Switched my evening reading from glaring white feeds to warm paper tones and a 65-character column.",
    xpost: {
      id: "1869420011223344556",
      url: "https://x.com/mayakulkarni/status/1869420011223344556",
      authorName: "Maya Kulkarni",
      authorHandle: "@mayakulkarni",
      createdAt: "Dec 19, 2026",
      text: "Switched my evening reading from glaring white feeds to warm paper tones and a 65-character column.\n\nWildest side effect: I actually finish long essays again, and my eyes don’t ache after 10 PM. Calm interfaces change what you have patience to read.",
      paragraphs: [
        "Switched my evening reading from glaring white feeds to warm paper tones and a 65-character column.",
        "Wildest side effect: I actually finish long essays again, and my eyes don’t ache after 10 PM. Calm interfaces change what you have patience to read.",
      ],
      media: [],
      quote: {
        id: "1869110002233445566",
        url: "https://x.com/dcho/status/1869110002233445566",
        authorName: "Daniel Cho",
        authorHandle: "@dcho",
        createdAt: "Dec 18, 2026",
        paragraphs: [
          "Reading on the web shouldn’t feel like sitting inside a slot machine. Give me ink, margin, and silence.",
        ],
        media: [],
      },
      sourceMethod: "sample",
    },
    wordCount: 68,
    readTimeMinutes: 1,
    scrollProgress: 0,
    scrollY: 0,
    highlights: [],
    createdAt: now,
    lastOpenedAt: now,
  };
}
