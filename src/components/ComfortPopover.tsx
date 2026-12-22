"use client";

import React, { useEffect, useRef } from "react";
import { Eye, Sun, RotateCcw } from "lucide-react";
import { FONTS, THEMES } from "@/lib/themes";
import type { FontId, ReaderSettings, ThemeId } from "@/types/reader";

interface ComfortPopoverProps {
  settings: ReaderSettings;
  onChange: (patch: Partial<ReaderSettings>) => void;
  onReset: () => void;
  onClose: () => void;
}

export function ComfortPopover({
  settings,
  onChange,
  onReset,
  onClose,
}: ComfortPopoverProps) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      const target = e.target as HTMLElement;
      if (
        ref.current &&
        !ref.current.contains(target) &&
        !target.closest("#btn-comfort-toggle")
      ) {
        onClose();
      }
    }
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [onClose]);

  const handleThemePick = (themeId: ThemeId) => {
    onChange({ theme: themeId, themeMode: "manual" });
  };

  const handleAutoTheme = () => {
    const prefersDark =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-color-scheme: dark)").matches;
    onChange({
      themeMode: "auto",
      theme: prefersDark ? "nocturnal" : "editorial",
    });
  };

  return (
    <div
      ref={ref}
      id="comfort-popover"
      className="comfort-popover"
      role="dialog"
      aria-label="Reading comfort settings"
    >
      {/* Themes */}
      <div>
        <div className="popover-section-label">
          <span>Paper &amp; Light</span>
          <button
            type="button"
            onClick={handleAutoTheme}
            className="sample-link"
            style={{
              textDecoration:
                settings.themeMode === "auto" ? "underline" : "none",
              fontWeight: settings.themeMode === "auto" ? 600 : 400,
              padding: "0 4px",
            }}
          >
            {settings.themeMode === "auto" ? "Auto (Device)" : "Match device"}
          </button>
        </div>
        <div className="theme-grid">
          {THEMES.map((t) => (
            <button
              key={t.id}
              type="button"
              className="theme-tile"
              aria-pressed={settings.theme === t.id}
              onClick={() => handleThemePick(t.id)}
              title={t.description}
            >
              <span className="theme-tile-dots">
                {t.swatch.map((hex, i) => (
                  <span
                    key={i}
                    className="theme-tile-dot"
                    style={{ backgroundColor: hex }}
                  />
                ))}
              </span>
              <span className="theme-tile-name">{t.shortName}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Typeface */}
      <div>
        <div className="popover-section-label">
          <span>Typeface</span>
        </div>
        <div className="font-grid">
          {FONTS.map((f) => (
            <button
              key={f.id}
              type="button"
              className="font-tile"
              aria-pressed={settings.font === f.id}
              onClick={() => onChange({ font: f.id as FontId })}
            >
              <span
                className="font-tile-name"
                style={{ fontFamily: f.cssVar }}
              >
                {f.name}
              </span>
              <span className="font-tile-sub">{f.sample}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Size, Line Height, Measure */}
      <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
        <div className="slider-row">
          <div className="popover-section-label" style={{ marginBottom: 0 }}>
            <span>Text Size</span>
            <span style={{ fontFamily: "var(--font-code)" }}>
              {settings.fontSize}px
            </span>
          </div>
          <input
            id="slider-font-size"
            type="range"
            min={15}
            max={24}
            step={1}
            value={settings.fontSize}
            onChange={(e) => onChange({ fontSize: Number(e.target.value) })}
            className="velum-range"
          />
        </div>

        <div className="slider-row">
          <div className="popover-section-label" style={{ marginBottom: 0 }}>
            <span>Line Spacing</span>
            <span style={{ fontFamily: "var(--font-code)" }}>
              {settings.lineHeight.toFixed(2)}
            </span>
          </div>
          <input
            id="slider-line-height"
            type="range"
            min={1.55}
            max={2.0}
            step={0.05}
            value={settings.lineHeight}
            onChange={(e) => onChange({ lineHeight: Number(e.target.value) })}
            className="velum-range"
          />
        </div>

        <div className="slider-row">
          <div className="popover-section-label" style={{ marginBottom: 0 }}>
            <span>Column Width</span>
            <span style={{ fontFamily: "var(--font-code)" }}>
              {settings.measure}ch
            </span>
          </div>
          <input
            id="slider-measure"
            type="range"
            min={56}
            max={74}
            step={2}
            value={settings.measure}
            onChange={(e) => onChange({ measure: Number(e.target.value) })}
            className="velum-range"
          />
        </div>

        <div className="slider-row">
          <div className="popover-section-label" style={{ marginBottom: 0 }}>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
              <Sun size={12} /> Warmth Filter
            </span>
            <span style={{ fontFamily: "var(--font-code)" }}>
              {settings.warmth}%
            </span>
          </div>
          <input
            id="slider-warmth"
            type="range"
            min={0}
            max={100}
            step={5}
            value={settings.warmth}
            onChange={(e) => onChange({ warmth: Number(e.target.value) })}
            className="velum-range"
          />
        </div>
      </div>

      {/* Focus Mode & Reset */}
      <div className="toggle-row">
        <button
          type="button"
          id="btn-popover-focus"
          className={`ghost-btn ${settings.focusMode ? "is-active" : ""}`}
          style={
            settings.focusMode
              ? {
                  background: "var(--accent-soft)",
                  color: "var(--accent)",
                  borderColor: "var(--accent)",
                }
              : undefined
          }
          onClick={() => onChange({ focusMode: !settings.focusMode })}
        >
          <Eye size={14} />
          Focus Mode: {settings.focusMode ? "On" : "Off"}
        </button>

        <button
          type="button"
          className="icon-btn"
          onClick={onReset}
          title="Reset typography defaults"
        >
          <RotateCcw size={13} />
          Reset
        </button>
      </div>

      {/* Compact Keyboard Reference */}
      <div
        style={{
          paddingTop: 10,
          borderTop: "1px solid var(--border)",
          color: "var(--muted)",
        }}
      >
        <div className="kbd-grid">
          <div className="kbd-row">
            <span>Cycle theme</span>
            <kbd className="kbd-key">t</kbd>
          </div>
          <div className="kbd-row">
            <span>Focus mode</span>
            <kbd className="kbd-key">f</kbd>
          </div>
          <div className="kbd-row">
            <span>Text size</span>
            <kbd className="kbd-key">+ / -</kbd>
          </div>
          <div className="kbd-row">
            <span>Smooth scroll</span>
            <kbd className="kbd-key">j / k</kbd>
          </div>
        </div>
      </div>
    </div>
  );
}
