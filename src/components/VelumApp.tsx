"use client";

import React, { useCallback, useEffect, useState } from "react";
import { ZenHome } from "./ZenHome";
import { ReaderView } from "./ReaderView";
import {
  createSampleArticle,
  createSampleXPost,
  deleteReadingItem,
  getAllReadingItems,
  loadSettings,
  persistSettings,
  saveReadingItem,
} from "@/lib/storage";
import { createReadingItemFromMarkdown } from "@/lib/markdown";
import { DEFAULT_SETTINGS, FONTS, getThemeMeta } from "@/lib/themes";
import type {
  ExtractResponse,
  ReaderSettings,
  ReadingItem,
} from "@/types/reader";

export function VelumApp() {
  const [settings, setSettings] = useState<ReaderSettings>(DEFAULT_SETTINGS);
  const [settingsHydrated, setSettingsHydrated] = useState(false);
  const [items, setItems] = useState<ReadingItem[]>([]);
  const [activeItem, setActiveItem] = useState<ReadingItem | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [homeKey, setHomeKey] = useState(0);
  const [homeTab, setHomeTab] = useState<"link" | "paste">("link");
  const [pastePrefill, setPastePrefill] = useState<{
    title?: string;
    url?: string;
  }>({});

  // Hydrate settings & local IndexedDB library
  useEffect(() => {
    let active = true;
    getAllReadingItems().then((saved) => {
      if (!active) return;
      setSettings(loadSettings());
      setSettingsHydrated(true);
      setItems(saved);
    });

    // Listen to OS light/dark changes when themeMode is auto
    const mq = window.matchMedia?.("(prefers-color-scheme: dark)");
    if (!mq) {
      return () => {
        active = false;
      };
    }
    const onSchemeChange = (e: MediaQueryListEvent) => {
      setSettings((prev) => {
        if (prev.themeMode !== "auto") return prev;
        return { ...prev, theme: e.matches ? "nocturnal" : "editorial" };
      });
    };
    mq.addEventListener("change", onSchemeChange);
    return () => {
      active = false;
      mq.removeEventListener("change", onSchemeChange);
    };
  }, []);

  // Apply theme & typography CSS variables to <html>
  useEffect(() => {
    if (!settingsHydrated) return;
    const root = document.documentElement;
    root.setAttribute("data-theme", settings.theme);

    const fontMeta = FONTS.find((f) => f.id === settings.font) ?? FONTS[0];
    root.style.setProperty("--reader-font", fontMeta.cssVar);
    root.style.setProperty("--reader-size", `${settings.fontSize}px`);
    root.style.setProperty("--reader-lh", String(settings.lineHeight));
    root.style.setProperty("--reader-measure", `${settings.measure}ch`);

    persistSettings(settings);
  }, [settings, settingsHydrated]);

  const handleSettingsChange = useCallback((patch: Partial<ReaderSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleResetSettings = useCallback(() => {
    const prefersDark =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-color-scheme: dark)").matches;
    setSettings({
      ...DEFAULT_SETTINGS,
      theme: prefersDark ? "nocturnal" : "editorial",
      themeMode: "auto",
    });
  }, []);

  const upsertAndOpenItem = useCallback(async (item: ReadingItem) => {
    await saveReadingItem(item);
    setItems((prev) => {
      const rest = prev.filter((i) => i.id !== item.id);
      return [item, ...rest];
    });
    setActiveItem(item);
  }, []);

  const handleExtractUrl = useCallback(
    async (rawUrl: string) => {
      setIsLoading(true);
      setErrorMessage(null);

      try {
        const res = await fetch("/api/extract", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ url: rawUrl }),
        });

        const data = (await res.json()) as ExtractResponse;
        if (!data.ok) {
          setErrorMessage(data.error || "Could not prepare this link.");
          return;
        }

        // Reuse existing item ID & highlights if same sourceUrl is already saved
        const existing = items.find(
          (i) => i.sourceUrl && i.sourceUrl === data.item.sourceUrl
        );
        const now = Date.now();
        const newItem: ReadingItem = {
          ...data.item,
          id:
            existing?.id ||
            `read-${now}-${Math.random().toString(36).slice(2, 8)}`,
          scrollProgress: existing?.scrollProgress ?? 0,
          scrollY: existing?.scrollY ?? 0,
          highlights: existing?.highlights ?? [],
          createdAt: existing?.createdAt ?? now,
          lastOpenedAt: now,
        };

        await upsertAndOpenItem(newItem);
      } catch {
        setErrorMessage(
          "Could not reach the server to fetch this link. You can paste the text directly instead."
        );
      } finally {
        setIsLoading(false);
      }
    },
    [items, upsertAndOpenItem]
  );

  const handleSubmitMarkdown = useCallback(
    async (raw: string, title?: string, sourceUrl?: string) => {
      const item = createReadingItemFromMarkdown(raw, title, sourceUrl);
      await upsertAndOpenItem(item);
    },
    [upsertAndOpenItem]
  );

  const handleOpenItem = useCallback(async (item: ReadingItem) => {
    const touched = { ...item, lastOpenedAt: Date.now() };
    await saveReadingItem(touched);
    setItems((prev) => [touched, ...prev.filter((i) => i.id !== touched.id)]);
    setActiveItem(touched);
  }, []);

  const handleUpdateItem = useCallback((updated: ReadingItem) => {
    setActiveItem(updated);
    setItems((prev) =>
      prev.map((i) => (i.id === updated.id ? updated : i))
    );
    saveReadingItem(updated);
  }, []);

  const handleDeleteItem = useCallback(async (id: string) => {
    await deleteReadingItem(id);
    setItems((prev) => prev.filter((i) => i.id !== id));
  }, []);

  const handleBackToHome = useCallback(() => {
    setActiveItem(null);
    setHomeTab("link");
    setPastePrefill({});
    setHomeKey((k) => k + 1);
    window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
  }, []);

  const handleSwitchToPaste = useCallback(
    (prefillTitle?: string, prefillUrl?: string) => {
      setActiveItem(null);
      setHomeTab("paste");
      setPastePrefill({ title: prefillTitle, url: prefillUrl });
      setHomeKey((k) => k + 1);
      window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
    },
    []
  );

  const handleTrySampleArticle = useCallback(() => {
    const existing = items.find((i) => i.id === "sample-article-quiet-attention");
    upsertAndOpenItem(existing ? { ...existing, lastOpenedAt: Date.now() } : createSampleArticle());
  }, [items, upsertAndOpenItem]);

  const handleTrySampleXPost = useCallback(() => {
    const existing = items.find((i) => i.id === "sample-xpost-calm-reading");
    upsertAndOpenItem(existing ? { ...existing, lastOpenedAt: Date.now() } : createSampleXPost());
  }, [items, upsertAndOpenItem]);

  const themeMeta = getThemeMeta(settings.theme);
  const warmthOpacity =
    settings.warmth > 0
      ? Number(
          ((settings.warmth / 100) * (themeMeta.isDark ? 0.08 : 0.14)).toFixed(3)
        )
      : 0;

  return (
    <>
      {/* Full-viewport Warmth / Blue-Light Filter */}
      {warmthOpacity > 0 && (
        <div
          className="velum-warmth-overlay"
          style={{ opacity: warmthOpacity }}
          aria-hidden="true"
        />
      )}

      {activeItem ? (
        <ReaderView
          item={activeItem}
          settings={settings}
          onSettingsChange={handleSettingsChange}
          onResetSettings={handleResetSettings}
          onUpdateItem={handleUpdateItem}
          onBack={handleBackToHome}
          onSwitchToPaste={handleSwitchToPaste}
        />
      ) : (
        <ZenHome
          key={homeKey}
          items={items}
          settings={settings}
          initialTab={homeTab}
          prefillTitle={pastePrefill.title}
          prefillUrl={pastePrefill.url}
          onSettingsChange={handleSettingsChange}
          onResetSettings={handleResetSettings}
          onExtractUrl={handleExtractUrl}
          onSubmitMarkdown={handleSubmitMarkdown}
          onOpenItem={handleOpenItem}
          onDeleteItem={handleDeleteItem}
          onTrySampleArticle={handleTrySampleArticle}
          onTrySampleXPost={handleTrySampleXPost}
          isLoading={isLoading}
          errorMessage={errorMessage}
          onClearError={() => setErrorMessage(null)}
        />
      )}
    </>
  );
}
