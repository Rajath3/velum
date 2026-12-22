import type { FontId, ReaderSettings, ThemeId } from "@/types/reader";

export interface ThemeMeta {
  id: ThemeId;
  name: string;
  shortName: string;
  description: string;
  isDark: boolean;
  swatch: [string, string, string]; // bg, ink, accent
  defaultFont: FontId;
}

export const THEMES: ThemeMeta[] = [
  {
    id: "editorial",
    name: "Warm Editorial Paper",
    shortName: "Paper",
    description: "Archival ivory tone with literary calm",
    isDark: false,
    swatch: ["#FBF7F0", "#2B2622", "#9A5B36"],
    defaultFont: "editorial-serif",
  },
  {
    id: "eink",
    name: "Soft E-Ink Zen",
    shortName: "E-Ink",
    description: "Matte e-paper stillness, softened contrast",
    isDark: false,
    swatch: ["#EFECE6", "#262624", "#4A5D4E"],
    defaultFont: "book-serif",
  },
  {
    id: "swiss",
    name: "Quiet Swiss Modernist",
    shortName: "Swiss",
    description: "Porcelain off-white with crisp precision",
    isDark: false,
    swatch: ["#F8F9FA", "#1C1E21", "#2B5B84"],
    defaultFont: "swiss-sans",
  },
  {
    id: "sage",
    name: "Sage Tint",
    shortName: "Sage",
    description: "Muted eucalyptus tint for tired eyes",
    isDark: false,
    swatch: ["#EDF2EC", "#232B24", "#3C6B4B"],
    defaultFont: "book-serif",
  },
  {
    id: "dusk",
    name: "Warm Dusk",
    shortName: "Dusk",
    description: "Low-contrast dim mode for early evening",
    isDark: true,
    swatch: ["#26231F", "#D2CABE", "#C79563"],
    defaultFont: "editorial-serif",
  },
  {
    id: "nocturnal",
    name: "Nocturnal Studio",
    shortName: "Nocturnal",
    description: "Warm obsidian with soft parchment ink",
    isDark: true,
    swatch: ["#161513", "#DCD6CB", "#D4A373"],
    defaultFont: "editorial-serif",
  },
];

export interface FontMeta {
  id: FontId;
  name: string;
  sample: string;
  cssVar: string;
}

export const FONTS: FontMeta[] = [
  {
    id: "editorial-serif",
    name: "Newsreader",
    sample: "Editorial Serif",
    cssVar: "var(--font-editorial-serif)",
  },
  {
    id: "book-serif",
    name: "Literata",
    sample: "Book / E-Ink Serif",
    cssVar: "var(--font-book-serif)",
  },
  {
    id: "swiss-sans",
    name: "Inter",
    sample: "Clean Sans",
    cssVar: "var(--font-swiss-sans)",
  },
  {
    id: "hyperlegible",
    name: "Atkinson",
    sample: "Hyperlegible",
    cssVar: "var(--font-hyperlegible)",
  },
];

export const DEFAULT_SETTINGS: ReaderSettings = {
  theme: "editorial",
  themeMode: "auto",
  font: "editorial-serif",
  fontSize: 19,
  lineHeight: 1.78,
  measure: 64,
  warmth: 0,
  focusMode: false,
};

export function getThemeMeta(id: ThemeId): ThemeMeta {
  return THEMES.find((t) => t.id === id) ?? THEMES[0];
}

export function getNextThemeId(current: ThemeId): ThemeId {
  const idx = THEMES.findIndex((t) => t.id === current);
  return THEMES[(idx + 1) % THEMES.length].id;
}
