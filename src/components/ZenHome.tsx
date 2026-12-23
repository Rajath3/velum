"use client";

import React, { useMemo, useState } from "react";
import {
  Link2,
  FileText,
  ArrowRight,
  Loader2,
  Trash2,
  Highlighter,
  SlidersHorizontal,
  LogOut,
  Users,
} from "lucide-react";
import { THEMES } from "@/lib/themes";
import { ComfortPopover } from "./ComfortPopover";
import { AccessDrawer } from "./AccessDrawer";
import type { AllowedUserRecord } from "@/lib/firebase";
import type { ReaderSettings, ReadingItem, ThemeId } from "@/types/reader";

interface ZenHomeProps {
  items: ReadingItem[];
  settings: ReaderSettings;
  userEmail?: string | null;
  isAdmin?: boolean;
  allowedUsers?: AllowedUserRecord[];
  onInviteUser?: (email: string, label?: string) => Promise<void>;
  onRevokeUser?: (email: string) => Promise<void>;
  onSignOut?: () => void;
  initialTab?: "link" | "paste";
  prefillTitle?: string;
  prefillUrl?: string;
  onSettingsChange: (patch: Partial<ReaderSettings>) => void;
  onResetSettings: () => void;
  onExtractUrl: (url: string) => Promise<void>;
  onSubmitMarkdown: (raw: string, title?: string, sourceUrl?: string) => void;
  onOpenItem: (item: ReadingItem) => void;
  onDeleteItem: (id: string) => void;
  onTrySampleArticle: () => void;
  onTrySampleXPost: () => void;
  isLoading: boolean;
  errorMessage: string | null;
  onClearError: () => void;
}

export function ZenHome({
  items,
  settings,
  userEmail,
  isAdmin = false,
  allowedUsers = [],
  onInviteUser,
  onRevokeUser,
  onSignOut,
  initialTab = "link",
  prefillTitle = "",
  prefillUrl = "",
  onSettingsChange,
  onResetSettings,
  onExtractUrl,
  onSubmitMarkdown,
  onOpenItem,
  onDeleteItem,
  onTrySampleArticle,
  onTrySampleXPost,
  isLoading,
  errorMessage,
  onClearError,
}: ZenHomeProps) {
  const [tab, setTab] = useState<"link" | "paste">(initialTab);
  const [urlInput, setUrlInput] = useState("");
  const [pasteTitle, setPasteTitle] = useState(prefillTitle);
  const [pasteText, setPasteText] = useState("");
  const [search, setSearch] = useState("");
  const [comfortOpen, setComfortOpen] = useState(false);
  const [accessOpen, setAccessOpen] = useState(false);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (i) =>
        i.title.toLowerCase().includes(q) ||
        (i.author || "").toLowerCase().includes(q) ||
        (i.siteName || "").toLowerCase().includes(q) ||
        (i.domain || "").toLowerCase().includes(q)
    );
  }, [items, search]);

  const handleLinkSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!urlInput.trim() || isLoading) return;
    await onExtractUrl(urlInput.trim());
  };

  const handlePasteSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pasteText.trim()) return;
    onSubmitMarkdown(
      pasteText,
      pasteTitle.trim() || undefined,
      prefillUrl || undefined
    );
  };

  const handleThemeQuickPick = (themeId: ThemeId) => {
    onSettingsChange({ theme: themeId, themeMode: "manual" });
  };

  return (
    <div className="zen-shell">
      {/* Top Bar */}
      <header className="zen-topbar">
        <div className="brand-mark">
          <span className="brand-wordmark">Velum</span>
          <span className="brand-dot" aria-hidden="true" />
        </div>

        <div className="zen-topbar-actions">
          <div className="theme-strip" role="group" aria-label="Quick theme switcher">
            {THEMES.map((t) => (
              <button
                key={t.id}
                type="button"
                className="swatch-btn"
                style={{ backgroundColor: t.swatch[0] }}
                aria-label={`${t.name} theme`}
                aria-pressed={settings.theme === t.id}
                title={t.name}
                onClick={() => handleThemeQuickPick(t.id)}
              />
            ))}
          </div>

          <button
            id="btn-comfort-toggle"
            type="button"
            className="icon-btn"
            aria-pressed={comfortOpen}
            onClick={() => {
              setAccessOpen(false);
              setComfortOpen((prev) => !prev);
            }}
            title="Typography & eye comfort"
          >
            <SlidersHorizontal size={15} />
          </button>

          {isAdmin && onInviteUser && onRevokeUser && (
            <button
              id="btn-manage-access"
              type="button"
              className="icon-btn"
              aria-pressed={accessOpen}
              onClick={() => {
                setComfortOpen(false);
                setAccessOpen((prev) => !prev);
              }}
              title="Manage invited people"
            >
              <Users size={15} />
              {allowedUsers.length > 0 && (
                <span style={{ fontSize: 12 }}>{allowedUsers.length}</span>
              )}
            </button>
          )}

          {onSignOut && (
            <button
              id="btn-sign-out"
              type="button"
              className="icon-btn"
              onClick={onSignOut}
              title={userEmail ? `Sign out (${userEmail})` : "Sign out"}
              aria-label="Sign out"
            >
              <LogOut size={15} />
            </button>
          )}
        </div>
      </header>

      {comfortOpen && (
        <ComfortPopover
          settings={settings}
          onChange={onSettingsChange}
          onReset={onResetSettings}
          onClose={() => setComfortOpen(false)}
        />
      )}

      {accessOpen && isAdmin && userEmail && onInviteUser && onRevokeUser && (
        <AccessDrawer
          ownerEmail={userEmail}
          allowedUsers={allowedUsers}
          onInvite={onInviteUser}
          onRevoke={onRevokeUser}
          onClose={() => setAccessOpen(false)}
        />
      )}

      {/* Zen Center Stage */}
      <main className="zen-main">
        <section className="zen-hero">
          <h1 className="zen-title">Read without the noise.</h1>
          <p className="zen-subtitle">
            Drop any web article or X post for a calm, glare-free reading page.
            {userEmail
              ? " Your library and highlights stay synced privately across your devices."
              : " Everything stays privately in your browser."}
          </p>
        </section>

        {/* Drop Card */}
        <section className="drop-card" aria-label="Add reading">
          <div className="drop-tabs" role="tablist">
            <div className="drop-tab-group">
              <button
                id="tab-drop-link"
                type="button"
                role="tab"
                className="drop-tab"
                aria-selected={tab === "link"}
                onClick={() => {
                  setTab("link");
                  onClearError();
                }}
              >
                <Link2 size={14} />
                Drop Link
              </button>
              <button
                id="tab-paste-text"
                type="button"
                role="tab"
                className="drop-tab"
                aria-selected={tab === "paste"}
                onClick={() => {
                  setTab("paste");
                  onClearError();
                }}
              >
                <FileText size={14} />
                Paste Text / Markdown
              </button>
            </div>
            <span className="drop-hint">
              {tab === "link" ? "Articles & X posts" : "Supports Markdown"}
            </span>
          </div>

          {tab === "link" ? (
            <form onSubmit={handleLinkSubmit} className="url-form">
              <input
                id="input-url"
                type="text"
                inputMode="url"
                autoComplete="off"
                spellCheck={false}
                placeholder="Paste an article or x.com link…"
                value={urlInput}
                onChange={(e) => {
                  setUrlInput(e.target.value);
                  if (errorMessage) onClearError();
                }}
                className="url-input"
                aria-label="Article or X post link"
                disabled={isLoading}
              />
              <button
                id="btn-read-link"
                type="submit"
                className="primary-btn"
                disabled={isLoading || !urlInput.trim()}
              >
                {isLoading ? (
                  <>
                    <Loader2 size={15} className="spin" />
                    Preparing…
                  </>
                ) : (
                  <>
                    Read
                    <ArrowRight size={15} />
                  </>
                )}
              </button>
            </form>
          ) : (
            <form onSubmit={handlePasteSubmit} className="paste-form">
              <input
                id="input-paste-title"
                type="text"
                placeholder="Title (optional — auto-detected from first heading)"
                value={pasteTitle}
                onChange={(e) => setPasteTitle(e.target.value)}
                className="paste-title-input"
              />
              <textarea
                id="input-paste-body"
                placeholder="Paste any article text, newsletter, or Markdown here…"
                value={pasteText}
                onChange={(e) => setPasteText(e.target.value)}
                className="paste-textarea"
              />
              <div className="paste-footer">
                <span style={{ fontSize: 12.5, color: "var(--muted)" }}>
                  {userEmail
                    ? "Saved privately to your personal library."
                    : "Formatted locally — never leaves your device."}
                </span>
                <button
                  id="btn-read-paste"
                  type="submit"
                  className="primary-btn"
                  disabled={!pasteText.trim()}
                >
                  Open in Reader
                  <ArrowRight size={15} />
                </button>
              </div>
            </form>
          )}

          {errorMessage && (
            <div className="error-banner" role="alert">
              <span>{errorMessage}</span>
              <button
                type="button"
                className="ghost-btn"
                onClick={() => {
                  onClearError();
                  setTab("paste");
                }}
              >
                Paste text instead
              </button>
            </div>
          )}
        </section>

        {/* Subtle Sample Links */}
        <div className="sample-strip">
          <span>Try a sample:</span>
          <button
            id="btn-sample-article"
            type="button"
            className="sample-link"
            onClick={onTrySampleArticle}
          >
            Editorial essay
          </button>
          <span aria-hidden="true">·</span>
          <button
            id="btn-sample-xpost"
            type="button"
            className="sample-link"
            onClick={onTrySampleXPost}
          >
            Pure X post
          </button>
        </div>

        {/* Recent Saved Reads */}
        {items.length > 0 && (
          <section className="library-section" aria-label="Recent reads">
            <div className="library-header">
              <h2 className="library-heading">
                Recent Reads ({items.length})
              </h2>
              {items.length > 2 && (
                <input
                  id="input-library-search"
                  type="search"
                  placeholder="Filter reads…"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="library-search"
                  aria-label="Filter saved reads"
                />
              )}
            </div>

            <ul className="library-list">
              {filteredItems.map((item) => {
                const pct = Math.round((item.scrollProgress || 0) * 100);
                return (
                  <li key={item.id} className="library-row">
                    <button
                      type="button"
                      className="library-row-main"
                      onClick={() => onOpenItem(item)}
                    >
                      <div className="library-row-title">{item.title}</div>
                      <div className="library-row-meta">
                        <span className="kind-tag">
                          {item.kind === "xpost"
                            ? "X Post"
                            : item.kind === "paywalled"
                              ? "Paywall"
                              : item.kind === "markdown"
                                ? "Note"
                                : "Article"}
                        </span>
                        <span>{item.siteName || item.domain}</span>
                        <span>·</span>
                        <span>{item.readTimeMinutes} min</span>
                        {pct > 3 && pct < 98 && (
                          <span className="progress-mini">
                            · Resume {pct}%
                          </span>
                        )}
                        {pct >= 98 && (
                          <span className="progress-mini">· Finished</span>
                        )}
                        {item.highlights.length > 0 && (
                          <span
                            style={{
                              display: "inline-flex",
                              alignItems: "center",
                              gap: 3,
                            }}
                          >
                            · <Highlighter size={11} /> {item.highlights.length}
                          </span>
                        )}
                      </div>
                    </button>

                    <button
                      type="button"
                      className="delete-item-btn"
                      onClick={() => onDeleteItem(item.id)}
                      aria-label={`Remove ${item.title}`}
                      title="Remove from library"
                    >
                      <Trash2 size={15} />
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        )}
      </main>
    </div>
  );
}
