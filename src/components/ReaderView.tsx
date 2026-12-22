"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowUpRight,
  SlidersHorizontal,
  Eye,
  Highlighter,
  Copy,
  Download,
  Lock,
  FileText,
  X,
} from "lucide-react";
import { ComfortPopover } from "./ComfortPopover";
import { NotesDrawer } from "./NotesDrawer";
import { XPostView } from "./XPostView";
import { exportItemToMarkdown } from "@/lib/markdown";
import { getNextThemeId, getThemeMeta } from "@/lib/themes";
import type { HighlightItem, ReaderSettings, ReadingItem } from "@/types/reader";

interface ReaderViewProps {
  item: ReadingItem;
  settings: ReaderSettings;
  onSettingsChange: (patch: Partial<ReaderSettings>) => void;
  onResetSettings: () => void;
  onUpdateItem: (updated: ReadingItem) => void;
  onBack: () => void;
  onSwitchToPaste: (prefillTitle?: string, prefillUrl?: string) => void;
}

function applyHighlightsToHtml(
  html: string,
  highlights: HighlightItem[]
): string {
  if (!html || !highlights.length) return html;
  let result = html;
  for (const h of highlights) {
    const quote = h.quote.trim();
    if (quote.length < 4) continue;
    const escaped = quote.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    // Only highlight plain text matches outside HTML tags
    const regex = new RegExp(`(?![^<]*>)(${escaped})`, "i");
    result = result.replace(regex, `<mark class="velum-highlight-mark">$1</mark>`);
  }
  return result;
}

export function ReaderView({
  item,
  settings,
  onSettingsChange,
  onResetSettings,
  onUpdateItem,
  onBack,
  onSwitchToPaste,
}: ReaderViewProps) {
  const [chromeVisible, setChromeVisible] = useState(true);
  const [progress, setProgress] = useState(item.scrollProgress || 0);
  const [comfortOpen, setComfortOpen] = useState(false);
  const [notesOpen, setNotesOpen] = useState(false);
  const [lightbox, setLightbox] = useState<{ url: string; alt?: string } | null>(
    null
  );
  const [toast, setToast] = useState<string | null>(null);
  const [selectionBtn, setSelectionBtn] = useState<{
    text: string;
    x: number;
    y: number;
  } | null>(null);

  const canvasRef = useRef<HTMLDivElement>(null);
  const lastScrollYRef = useRef(0);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const focusedIndexRef = useRef(0);
  const itemRef = useRef(item);

  useEffect(() => {
    itemRef.current = item;
  }, [item]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(null), 2000);
  }, []);

  // Restore saved scroll position when opening an item
  useEffect(() => {
    const savedY = item.scrollY || 0;
    const raf = requestAnimationFrame(() => {
      window.scrollTo({ top: savedY, behavior: "instant" as ScrollBehavior });
      lastScrollYRef.current = savedY;
    });
    return () => cancelAnimationFrame(raf);
  }, [item.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Track scroll progress, auto-hide topbar, and persist scroll position
  useEffect(() => {
    function onScroll() {
      const y = window.scrollY;
      const docHeight =
        document.documentElement.scrollHeight - window.innerHeight;
      const pct = docHeight > 20 ? Math.min(1, Math.max(0, y / docHeight)) : 1;
      setProgress(pct);

      const delta = y - lastScrollYRef.current;
      if (y < 70) {
        setChromeVisible(true);
      } else if (delta > 10 && !comfortOpen && !notesOpen) {
        setChromeVisible(false);
      } else if (delta < -10) {
        setChromeVisible(true);
      }
      lastScrollYRef.current = y;

      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
      saveTimerRef.current = setTimeout(() => {
        const cur = itemRef.current;
        onUpdateItem({
          ...cur,
          scrollY: Math.round(y),
          scrollProgress: Number(pct.toFixed(3)),
          lastOpenedAt: Date.now(),
        });
      }, 350);
    }

    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    };
  }, [comfortOpen, notesOpen, onUpdateItem]);

  // Reveal chrome when hovering near top of viewport
  useEffect(() => {
    function onMouseMove(e: MouseEvent) {
      if (e.clientY <= 52) {
        setChromeVisible(true);
      }
    }
    window.addEventListener("mousemove", onMouseMove, { passive: true });
    return () => window.removeEventListener("mousemove", onMouseMove);
  }, []);

  // Highlight selection detection
  useEffect(() => {
    function handleSelection() {
      const sel = window.getSelection();
      if (!sel || sel.isCollapsed) {
        setSelectionBtn(null);
        return;
      }
      const text = sel.toString().trim().replace(/\s+/g, " ");
      if (text.length < 4 || text.length > 600) {
        setSelectionBtn(null);
        return;
      }
      const anchorNode = sel.anchorNode;
      if (!canvasRef.current || !anchorNode || !canvasRef.current.contains(anchorNode)) {
        setSelectionBtn(null);
        return;
      }
      const range = sel.getRangeAt(0);
      const rect = range.getBoundingClientRect();
      if (rect.width === 0 && rect.height === 0) return;

      setSelectionBtn({
        text,
        x: Math.min(window.innerWidth - 70, Math.max(70, rect.left + rect.width / 2)),
        y: Math.max(60, rect.top - 10),
      });
    }

    document.addEventListener("mouseup", handleSelection);
    document.addEventListener("touchend", handleSelection);
    return () => {
      document.removeEventListener("mouseup", handleSelection);
      document.removeEventListener("touchend", handleSelection);
    };
  }, []);

  // Click-to-zoom images inside article prose + click-to-focus in Focus Mode
  const handleCanvasClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    if (target.tagName === "IMG" && target.closest(".velum-prose")) {
      const img = target as HTMLImageElement;
      setLightbox({ url: img.src, alt: img.alt });
      return;
    }

    if (settings.focusMode && canvasRef.current) {
      const block = target.closest(
        ".velum-prose > *, .x-focus-block"
      ) as HTMLElement | null;
      if (block) {
        const blocks = Array.from(
          canvasRef.current.querySelectorAll<HTMLElement>(
            ".velum-prose > *, .x-focus-block"
          )
        );
        blocks.forEach((b) => b.classList.remove("is-focused"));
        block.classList.add("is-focused");
        const idx = blocks.indexOf(block);
        if (idx >= 0) focusedIndexRef.current = idx;
      }
    }
  };

  // Focus Mode helper to step blocks with j/k
  const stepFocusBlock = useCallback((direction: 1 | -1) => {
    if (!canvasRef.current) return;
    const blocks = Array.from(
      canvasRef.current.querySelectorAll<HTMLElement>(
        ".velum-prose > *, .x-focus-block"
      )
    );
    if (!blocks.length) return;
    const nextIdx = Math.min(
      blocks.length - 1,
      Math.max(0, focusedIndexRef.current + direction)
    );
    focusedIndexRef.current = nextIdx;
    blocks.forEach((b, i) => b.classList.toggle("is-focused", i === nextIdx));
    blocks[nextIdx].scrollIntoView({ behavior: "smooth", block: "center" });
  }, []);

  // Copy & Download Markdown
  const handleCopyMarkdown = useCallback(async () => {
    const md = exportItemToMarkdown(itemRef.current, true);
    try {
      await navigator.clipboard.writeText(md);
      showToast("Copied clean Markdown");
    } catch {
      showToast("Clipboard unavailable");
    }
  }, [showToast]);

  const handleDownloadMarkdown = useCallback(() => {
    const md = exportItemToMarkdown(itemRef.current, true);
    const slug = itemRef.current.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 50);
    const blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${slug || "velum-read"}.md`;
    a.click();
    URL.revokeObjectURL(url);
    showToast("Downloaded .md file");
  }, [showToast]);

  // Keyboard-first reading shortcuts
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable);
      if (isTyping) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      if (e.key === "Escape") {
        if (lightbox) {
          setLightbox(null);
        } else if (comfortOpen) {
          setComfortOpen(false);
        } else if (notesOpen) {
          setNotesOpen(false);
        } else {
          onBack();
        }
        return;
      }

      if (e.key === "t" || e.key === "T") {
        e.preventDefault();
        const nextTheme = getNextThemeId(settings.theme);
        onSettingsChange({ theme: nextTheme, themeMode: "manual" });
        showToast(`Theme: ${getThemeMeta(nextTheme).name}`);
      } else if (e.key === "f" || e.key === "F") {
        e.preventDefault();
        const next = !settings.focusMode;
        onSettingsChange({ focusMode: next });
        showToast(next ? "Focus Mode on" : "Focus Mode off");
      } else if (e.key === "w" || e.key === "W") {
        e.preventDefault();
        const nextWarmth = settings.warmth > 0 ? 0 : 40;
        onSettingsChange({ warmth: nextWarmth });
        showToast(nextWarmth > 0 ? `Warmth ${nextWarmth}%` : "Warmth off");
      } else if (e.key === "+" || e.key === "=") {
        e.preventDefault();
        const next = Math.min(24, settings.fontSize + 1);
        onSettingsChange({ fontSize: next });
        showToast(`Text size ${next}px`);
      } else if (e.key === "-" || e.key === "_") {
        e.preventDefault();
        const next = Math.max(15, settings.fontSize - 1);
        onSettingsChange({ fontSize: next });
        showToast(`Text size ${next}px`);
      } else if (e.key === "j" || e.key === "ArrowDown") {
        if (settings.focusMode) {
          e.preventDefault();
          stepFocusBlock(1);
        } else if (e.key === "j") {
          e.preventDefault();
          window.scrollBy({ top: 180, behavior: "smooth" });
        }
      } else if (e.key === "k" || e.key === "ArrowUp") {
        if (settings.focusMode) {
          e.preventDefault();
          stepFocusBlock(-1);
        } else if (e.key === "k") {
          e.preventDefault();
          window.scrollBy({ top: -180, behavior: "smooth" });
        }
      } else if (e.key === "n" || e.key === "N") {
        e.preventDefault();
        setNotesOpen((prev) => !prev);
      } else if (e.key === "m" || e.key === "M") {
        e.preventDefault();
        handleCopyMarkdown();
      }
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    lightbox,
    comfortOpen,
    notesOpen,
    settings,
    onBack,
    onSettingsChange,
    showToast,
    stepFocusBlock,
    handleCopyMarkdown,
  ]);

  const handleAddHighlight = () => {
    if (!selectionBtn) return;
    const newHighlight: HighlightItem = {
      id: `hl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      quote: selectionBtn.text,
      note: "",
      createdAt: Date.now(),
    };
    onUpdateItem({
      ...item,
      highlights: [newHighlight, ...item.highlights],
    });
    setSelectionBtn(null);
    window.getSelection()?.removeAllRanges();
    showToast("Saved highlight");
  };

  const handleUpdateNote = (id: string, note: string) => {
    onUpdateItem({
      ...item,
      highlights: item.highlights.map((h) => (h.id === id ? { ...h, note } : h)),
    });
  };

  const handleRemoveHighlight = (id: string) => {
    onUpdateItem({
      ...item,
      highlights: item.highlights.filter((h) => h.id !== id),
    });
    showToast("Removed highlight");
  };

  const handleCopyHighlights = async () => {
    const lines = item.highlights.map((h) =>
      h.note?.trim() ? `> ${h.quote}\n\n*Note:* ${h.note.trim()}` : `> ${h.quote}`
    );
    try {
      await navigator.clipboard.writeText(lines.join("\n\n"));
      showToast("Copied highlights");
    } catch {
      showToast("Clipboard unavailable");
    }
  };

  const renderedHtml = useMemo(
    () => applyHighlightsToHtml(item.html || "", item.highlights),
    [item.html, item.highlights]
  );

  return (
    <div className={settings.focusMode ? "focus-mode-active" : undefined}>
      {/* Hairline Reading Progress Bar */}
      <div className="progress-hairline-track" aria-hidden="true">
        <div
          className="progress-hairline-fill"
          style={{ width: `${Math.round(progress * 100)}%` }}
        />
      </div>

      {/* Auto-Hiding Top Toolbar */}
      <header
        className={`reader-topbar ${chromeVisible ? "" : "is-hidden"}`}
        aria-label="Reader controls"
      >
        <div className="reader-topbar-left">
          <button
            id="btn-back-home"
            type="button"
            className="icon-btn"
            onClick={onBack}
            title="Back to Velum (Esc)"
          >
            <ArrowLeft size={16} />
            <span>Library</span>
          </button>
        </div>

        <div className="reader-topbar-center" title={item.title}>
          {item.siteName || item.domain || "Velum"} · {item.readTimeMinutes} min
          read
        </div>

        <div className="reader-topbar-right">
          <button
            id="btn-focus-toggle"
            type="button"
            className="icon-btn"
            aria-pressed={settings.focusMode}
            onClick={() => {
              const next = !settings.focusMode;
              onSettingsChange({ focusMode: next });
              showToast(next ? "Focus Mode on" : "Focus Mode off");
            }}
            title="Focus spotlight (f)"
          >
            <Eye size={15} />
          </button>

          <button
            id="btn-notes-toggle"
            type="button"
            className="icon-btn"
            aria-pressed={notesOpen}
            onClick={() => {
              setComfortOpen(false);
              setNotesOpen((prev) => !prev);
            }}
            title="Highlights & notes (n)"
          >
            <Highlighter size={15} />
            {item.highlights.length > 0 && (
              <span style={{ fontSize: 12 }}>{item.highlights.length}</span>
            )}
          </button>

          <button
            id="btn-copy-md"
            type="button"
            className="icon-btn"
            onClick={handleCopyMarkdown}
            title="Copy clean Markdown (m)"
          >
            <Copy size={15} />
          </button>

          <button
            id="btn-download-md"
            type="button"
            className="icon-btn"
            onClick={handleDownloadMarkdown}
            title="Download as .md"
          >
            <Download size={15} />
          </button>

          <button
            id="btn-comfort-toggle"
            type="button"
            className="icon-btn"
            aria-pressed={comfortOpen}
            onClick={() => {
              setNotesOpen(false);
              setComfortOpen((prev) => !prev);
            }}
            title="Appearance & eye comfort"
          >
            <SlidersHorizontal size={15} />
            <span>Aa</span>
          </button>
        </div>
      </header>

      {/* Typography & Eye-Comfort Popover */}
      {comfortOpen && (
        <ComfortPopover
          settings={settings}
          onChange={onSettingsChange}
          onReset={onResetSettings}
          onClose={() => setComfortOpen(false)}
        />
      )}

      {/* Main Reading Canvas */}
      <main
        ref={canvasRef}
        className="reader-canvas"
        onClick={handleCanvasClick}
      >
        {item.kind === "xpost" && item.xpost ? (
          <XPostView
            xpost={item.xpost}
            onZoomImage={(url, alt) => setLightbox({ url, alt })}
          />
        ) : item.kind === "paywalled" ? (
          <section className="paywall-card" aria-label="Paywalled article notice">
            <div className="paywall-badge">
              <Lock size={13} />
              <span>Under Paywall</span>
            </div>

            <h1 className="article-title" style={{ marginBottom: 12 }}>
              {item.title}
            </h1>

            <div className="article-byline" style={{ marginBottom: 18 }}>
              <span>
                {[item.siteName || item.domain, item.author, item.publishedAt]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
            </div>

            <p style={{ fontSize: 14.5, color: "var(--muted)", margin: "0 0 18px" }}>
              {item.paywallReason ||
                "This article is under a paywall or requires a subscriber sign-in."}
            </p>

            {item.coverImage && (
              <div className="article-cover" style={{ marginBottom: 22 }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={item.coverImage} alt={item.title} />
              </div>
            )}

            {item.excerpt ? (
              <div>
                <div
                  style={{
                    fontSize: 11.5,
                    textTransform: "uppercase",
                    letterSpacing: "0.08em",
                    color: "var(--muted)",
                    marginBottom: 8,
                  }}
                >
                  Available Summary
                </div>
                <blockquote className="paywall-summary">
                  {item.excerpt}
                </blockquote>
              </div>
            ) : (
              <p style={{ fontSize: 14, color: "var(--muted)", marginBottom: 24 }}>
                No public summary was exposed by this publisher.
              </p>
            )}

            <div className="paywall-actions">
              <button
                type="button"
                className="primary-btn"
                onClick={() => onSwitchToPaste(item.title, item.sourceUrl)}
              >
                <FileText size={15} />
                Paste Full Text / Markdown
              </button>

              {item.sourceUrl && (
                <a
                  href={item.sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="ghost-btn"
                  style={{ textDecoration: "none" }}
                >
                  Open Original <ArrowUpRight size={14} />
                </a>
              )}
            </div>
          </section>
        ) : (
          <article>
            <header className="article-header">
              <div className="article-kicker">
                <span>{item.siteName || item.domain || "Reading"}</span>
                <span className="article-kicker-muted">·</span>
                <span className="article-kicker-muted">
                  {item.readTimeMinutes} min read ({item.wordCount.toLocaleString()}{" "}
                  words)
                </span>
              </div>

              <h1 className="article-title">{item.title}</h1>

              <div className="article-byline">
                <span>
                  {[item.author, item.publishedAt].filter(Boolean).join(" · ") ||
                    "Saved in Velum"}
                </span>
                {item.sourceUrl && (
                  <a
                    href={item.sourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 4,
                      textDecoration: "none",
                      fontSize: 13,
                    }}
                  >
                    Original <ArrowUpRight size={13} />
                  </a>
                )}
              </div>
            </header>

            {item.coverImage &&
              !renderedHtml.includes(item.coverImage) && (
                <div className="article-cover">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={item.coverImage}
                    alt={item.title}
                    onClick={() =>
                      setLightbox({ url: item.coverImage!, alt: item.title })
                    }
                    style={{ cursor: "zoom-in" }}
                  />
                </div>
              )}

            <div
              className="velum-prose"
              dangerouslySetInnerHTML={{ __html: renderedHtml }}
            />
          </article>
        )}

        {/* Calm End Footer */}
        <footer className="reader-end-footer">
          <button type="button" className="ghost-btn" onClick={onBack}>
            <ArrowLeft size={14} /> Back to Zen Home
          </button>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button
              type="button"
              className="ghost-btn"
              onClick={handleCopyMarkdown}
            >
              <Copy size={13} /> Copy Markdown
            </button>
            <button
              type="button"
              className="ghost-btn"
              onClick={handleDownloadMarkdown}
            >
              <Download size={13} /> Export .md
            </button>
          </div>
        </footer>
      </main>

      {/* Floating Highlight Pill */}
      {selectionBtn && (
        <button
          type="button"
          className="selection-pill"
          style={{ left: selectionBtn.x, top: selectionBtn.y }}
          onMouseDown={(e) => {
            e.preventDefault();
            handleAddHighlight();
          }}
        >
          <Highlighter size={13} />
          Highlight
        </button>
      )}

      {/* Highlights & Margin Notes Drawer */}
      {notesOpen && (
        <NotesDrawer
          highlights={item.highlights}
          onUpdateNote={handleUpdateNote}
          onRemoveHighlight={handleRemoveHighlight}
          onCopyAll={handleCopyHighlights}
          onClose={() => setNotesOpen(false)}
        />
      )}

      {/* Lightbox */}
      {lightbox && (
        <div
          className="lightbox-backdrop"
          onClick={() => setLightbox(null)}
          role="dialog"
          aria-label="Expanded image"
        >
          <button
            type="button"
            className="lightbox-close"
            onClick={() => setLightbox(null)}
            aria-label="Close image preview"
          >
            <X size={20} />
          </button>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={lightbox.url}
            alt={lightbox.alt || "Expanded media"}
            className="lightbox-img"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}

      {/* Subtle Toast Feedback */}
      {toast && (
        <div className="toast-pill" role="status" aria-live="polite">
          {toast}
        </div>
      )}
    </div>
  );
}
