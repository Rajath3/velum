"use client";

import React from "react";
import { X, Trash2, Copy, Highlighter } from "lucide-react";
import type { HighlightItem } from "@/types/reader";

interface NotesDrawerProps {
  highlights: HighlightItem[];
  onUpdateNote: (id: string, note: string) => void;
  onRemoveHighlight: (id: string) => void;
  onCopyAll: () => void;
  onClose: () => void;
}

export function NotesDrawer({
  highlights,
  onUpdateNote,
  onRemoveHighlight,
  onCopyAll,
  onClose,
}: NotesDrawerProps) {
  return (
    <>
      <div className="drawer-backdrop" onClick={onClose} />
      <aside
        id="notes-drawer"
        className="notes-drawer"
        aria-label="Highlights and margin notes"
      >
        <div className="notes-drawer-header">
          <div>
            <div style={{ fontSize: 15, fontWeight: 600, color: "var(--ink)" }}>
              Highlights &amp; Notes
            </div>
            <div style={{ fontSize: 12, color: "var(--muted)" }}>
              {highlights.length === 0
                ? "Select any text while reading to highlight"
                : `${highlights.length} saved locally`}
            </div>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
            {highlights.length > 0 && (
              <button
                type="button"
                className="icon-btn"
                onClick={onCopyAll}
                title="Copy highlights as Markdown"
              >
                <Copy size={14} />
              </button>
            )}
            <button
              type="button"
              className="icon-btn"
              onClick={onClose}
              aria-label="Close highlights drawer"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        <div className="notes-drawer-body">
          {highlights.length === 0 ? (
            <div
              style={{
                textAlign: "center",
                padding: "48px 16px",
                color: "var(--muted)",
                fontSize: 13.5,
                lineHeight: 1.6,
              }}
            >
              <Highlighter
                size={24}
                style={{ opacity: 0.45, marginBottom: 10 }}
              />
              <p style={{ margin: 0 }}>
                Highlight any sentence in the text to save it here with your own
                quiet margin notes.
              </p>
            </div>
          ) : (
            highlights.map((h) => (
              <div key={h.id} className="highlight-card">
                <blockquote className="highlight-quote">“{h.quote}”</blockquote>
                <textarea
                  className="highlight-note-input"
                  placeholder="Add a margin note…"
                  value={h.note || ""}
                  onChange={(e) => onUpdateNote(h.id, e.target.value)}
                />
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    fontSize: 11.5,
                    color: "var(--muted)",
                  }}
                >
                  <span>
                    {new Date(h.createdAt).toLocaleDateString("en-US", {
                      month: "short",
                      day: "numeric",
                    })}
                  </span>
                  <button
                    type="button"
                    className="icon-btn"
                    style={{ height: 28, padding: "0 8px" }}
                    onClick={() => onRemoveHighlight(h.id)}
                    aria-label="Remove highlight"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </aside>
    </>
  );
}
