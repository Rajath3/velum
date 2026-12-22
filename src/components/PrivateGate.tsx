"use client";

import React, { useEffect, useState } from "react";
import { Lock, ExternalLink, Loader2 } from "lucide-react";
import { THEMES } from "@/lib/themes";
import { getNormalizedStandaloneUrl } from "@/lib/firebase";
import type { ReaderSettings, ThemeId } from "@/types/reader";

interface PrivateGateProps {
  settings: ReaderSettings;
  onSettingsChange: (patch: Partial<ReaderSettings>) => void;
  onSignIn: () => Promise<void>;
  isSigningIn: boolean;
  authError: string | null;
  showOpenInBrowser: boolean;
}

export function PrivateGate({
  settings,
  onSettingsChange,
  onSignIn,
  isSigningIn,
  authError,
  showOpenInBrowser,
}: PrivateGateProps) {
  const [inIframe, setInIframe] = useState(false);
  const [standaloneUrl, setStandaloneUrl] = useState("");

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (!active) return;
      try {
        setInIframe(window.self !== window.top);
      } catch {
        setInIframe(true);
      }
      setStandaloneUrl(getNormalizedStandaloneUrl());
    });
    return () => {
      active = false;
    };
  }, []);

  const handleThemePick = (themeId: ThemeId) => {
    onSettingsChange({ theme: themeId, themeMode: "manual" });
  };

  const needsStandaloneLink = inIframe || showOpenInBrowser;

  return (
    <div className="zen-shell">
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
                onClick={() => handleThemePick(t.id)}
              />
            ))}
          </div>
        </div>
      </header>

      <main className="zen-main" style={{ display: "flex", alignItems: "center", justifyContent: "center" }}>
        <section className="private-gate-card" aria-label="Private reading sanctuary sign in">
          <div className="paywall-badge" style={{ marginBottom: 20 }}>
            <Lock size={13} />
            <span>Private Sanctuary</span>
          </div>

          <h1 className="zen-title" style={{ fontSize: "clamp(28px, 4.5vw, 38px)", marginBottom: 12 }}>
            Quiet reading, just for you.
          </h1>

          <p className="zen-subtitle" style={{ marginBottom: 28 }}>
            Sign in with your personal Google account to open your reading library,
            highlights, and eye-comfort settings across your devices.
          </p>

          <button
            id="btn-google-signin"
            type="button"
            className="primary-btn google-signin-btn"
            onClick={onSignIn}
            disabled={isSigningIn}
          >
            {isSigningIn ? (
              <>
                <Loader2 size={16} className="spin" />
                Signing in…
              </>
            ) : (
              <span>Sign in with Google</span>
            )}
          </button>

          {authError && (
            <div className="error-banner" role="alert" style={{ marginTop: 18, textAlign: "left" }}>
              <span>{authError}</span>
            </div>
          )}

          {needsStandaloneLink && standaloneUrl && (
            <div style={{ marginTop: 18 }}>
              <a
                href={standaloneUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="ghost-btn"
                style={{ textDecoration: "none" }}
              >
                Open in Browser to Sign In <ExternalLink size={13} />
              </a>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
