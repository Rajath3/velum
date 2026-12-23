"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { onAuthStateChanged, type User } from "firebase/auth";
import { ZenHome } from "./ZenHome";
import { ReaderView } from "./ReaderView";
import { PrivateGate } from "./PrivateGate";
import {
  createSampleArticle,
  createSampleXPost,
  deleteReadingItem,
  getAllReadingItems,
  loadSettings,
  persistSettings,
  saveReadingItem,
} from "@/lib/storage";
import {
  deleteReadFromFirestore,
  initClientFirebase,
  inviteAllowedUser,
  loadPreferencesFromFirestore,
  revokeAllowedUser,
  savePreferencesToFirestore,
  signInWithGooglePopup,
  signOutUser,
  subscribeToAllowedUsers,
  subscribeToOwnerReads,
  subscribeToUserAccessStatus,
  upsertReadToFirestore,
  type AllowedUserRecord,
} from "@/lib/firebase";
import { createReadingItemFromMarkdown } from "@/lib/markdown";
import { DEFAULT_SETTINGS, FONTS, getThemeMeta } from "@/lib/themes";
import type { PublicFirebaseConfig } from "@/lib/firebase-config";
import type {
  ExtractResponse,
  ReaderSettings,
  ReadingItem,
} from "@/types/reader";

interface VelumAppProps {
  firebaseConfig: PublicFirebaseConfig | null;
  ownerEmail: string | null;
}

export function VelumApp({ firebaseConfig, ownerEmail }: VelumAppProps) {
  const fb = useMemo(() => initClientFirebase(firebaseConfig), [firebaseConfig]);
  const isCloudMode = fb !== null;

  const [settings, setSettings] = useState<ReaderSettings>(DEFAULT_SETTINGS);
  const [settingsHydrated, setSettingsHydrated] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(!isCloudMode);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [showOpenInBrowser, setShowOpenInBrowser] = useState(false);

  const [allowedUsers, setAllowedUsers] = useState<AllowedUserRecord[]>([]);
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

  const prefSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const isAdmin = Boolean(
    user &&
      ownerEmail &&
      user.email?.trim().toLowerCase() === ownerEmail.trim().toLowerCase()
  );

  // Hydrate initial device/local visual settings + local IndexedDB only when running without Firebase
  useEffect(() => {
    let active = true;
    Promise.resolve().then(async () => {
      if (!active) return;
      setSettings(loadSettings());
      setSettingsHydrated(true);
      if (!isCloudMode) {
        const saved = await getAllReadingItems();
        if (active) setItems(saved);
      }
    });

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
  }, [isCloudMode]);

  // Firebase Auth listener + real-time allowlist & scoped Firestore subscriptions
  useEffect(() => {
    if (!fb) return;

    let unsubReads: (() => void) | null = null;
    let unsubAllowedList: (() => void) | null = null;
    let unsubSelfAccess: (() => void) | null = null;

    const cleanupDataListeners = () => {
      unsubReads?.();
      unsubReads = null;
      unsubAllowedList?.();
      unsubAllowedList = null;
    };

    const startUserSync = (authedUser: User, asAdmin: boolean) => {
      cleanupDataListeners();
      setAuthError(null);
      setShowOpenInBrowser(false);
      setUser(authedUser);
      setAuthReady(true);

      loadPreferencesFromFirestore(fb.db, authedUser.uid)
        .then((remotePrefs) => {
          if (remotePrefs) {
            setSettings((prev) => ({ ...prev, ...remotePrefs }));
          }
        })
        .catch(() => {});

      unsubReads = subscribeToOwnerReads(
        fb.db,
        authedUser.uid,
        (syncedItems) => {
          setItems(syncedItems);
        },
        () => {
          setErrorMessage(
            "Unable to sync your reading library right now. Please reload."
          );
        }
      );

      if (asAdmin) {
        unsubAllowedList = subscribeToAllowedUsers(fb.db, (list) => {
          setAllowedUsers(list);
        });
      } else {
        setAllowedUsers([]);
      }
    };

    const unsubAuth = onAuthStateChanged(fb.auth, async (nextUser) => {
      cleanupDataListeners();
      unsubSelfAccess?.();
      unsubSelfAccess = null;

      if (!nextUser) {
        setUser(null);
        setItems([]);
        setAllowedUsers([]);
        setActiveItem(null);
        setAuthReady(true);
        return;
      }

      const normalizedEmail = nextUser.email?.trim().toLowerCase() || "";
      const isOwnerAdmin =
        !ownerEmail || normalizedEmail === ownerEmail.trim().toLowerCase();

      if (isOwnerAdmin) {
        startUserSync(nextUser, Boolean(ownerEmail));
        return;
      }

      if (!normalizedEmail || !nextUser.emailVerified) {
        setAuthError("A verified Google account is required.");
        await signOutUser(fb.auth);
        setUser(null);
        setItems([]);
        setActiveItem(null);
        setAuthReady(true);
        return;
      }

      // Live listener on the invited user's own allowlist doc for instant grant/revocation
      let hadAccess = false;
      unsubSelfAccess = subscribeToUserAccessStatus(
        fb.db,
        normalizedEmail,
        async (allowed) => {
          if (allowed) {
            if (!hadAccess) {
              hadAccess = true;
              startUserSync(nextUser, false);
            }
          } else {
            cleanupDataListeners();
            setAuthError(
              hadAccess
                ? "Your access to this reading sanctuary was removed by the owner."
                : "This private reading sanctuary is invite-only. Ask the owner to add your Google email."
            );
            setUser(null);
            setItems([]);
            setActiveItem(null);
            setAuthReady(true);
            await signOutUser(fb.auth);
          }
        }
      );
    });

    return () => {
      cleanupDataListeners();
      unsubSelfAccess?.();
      unsubAuth();
    };
  }, [fb, ownerEmail]);

  // Apply theme & typography CSS variables to <html> and sync preferences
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

    if (fb && user) {
      if (prefSaveTimerRef.current) clearTimeout(prefSaveTimerRef.current);
      prefSaveTimerRef.current = setTimeout(() => {
        savePreferencesToFirestore(fb.db, user.uid, settings).catch(() => {});
      }, 450);
    }
  }, [settings, settingsHydrated, fb, user]);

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

  const handleSignIn = useCallback(async () => {
    if (!fb) return;
    setIsSigningIn(true);
    setAuthError(null);
    try {
      await signInWithGooglePopup(fb.auth);
    } catch (err: unknown) {
      const code =
        typeof err === "object" && err !== null && "code" in err
          ? String((err as { code?: unknown }).code)
          : "";
      if (
        code === "auth/popup-blocked" ||
        code === "auth/popup-closed-by-user" ||
        code === "auth/cancelled-popup-request" ||
        code === "auth/unauthorized-domain"
      ) {
        setShowOpenInBrowser(true);
        setAuthError(
          code === "auth/unauthorized-domain"
            ? "Sign-in domain is finishing propagation. Wait a moment and reload, or open in a full browser tab."
            : "Sign-in popup was blocked or closed. Try again or open Velum in a standalone browser tab."
        );
      } else {
        setAuthError("Could not complete Google Sign-In. Please try again.");
      }
    } finally {
      setIsSigningIn(false);
    }
  }, [fb]);

  const handleSignOut = useCallback(async () => {
    if (!fb) return;
    await signOutUser(fb.auth);
    setActiveItem(null);
  }, [fb]);

  const handleInviteUser = useCallback(
    async (email: string, label?: string) => {
      if (!fb || !user || !isAdmin) return;
      await inviteAllowedUser(fb.db, user.uid, email, label);
    },
    [fb, user, isAdmin]
  );

  const handleRevokeUser = useCallback(
    async (email: string) => {
      if (!fb || !user || !isAdmin) return;
      await revokeAllowedUser(fb.db, email);
    },
    [fb, user, isAdmin]
  );

  const persistItem = useCallback(
    async (item: ReadingItem) => {
      if (fb && user) {
        await upsertReadToFirestore(fb.db, user.uid, item);
      } else if (!isCloudMode) {
        await saveReadingItem(item);
      }
    },
    [fb, user, isCloudMode]
  );

  const upsertAndOpenItem = useCallback(
    async (item: ReadingItem) => {
      setItems((prev) => [item, ...prev.filter((i) => i.id !== item.id)]);
      setActiveItem(item);
      try {
        await persistItem(item);
      } catch {
        setErrorMessage("Could not save this read to your synced library.");
      }
    },
    [persistItem]
  );

  const handleExtractUrl = useCallback(
    async (rawUrl: string) => {
      setIsLoading(true);
      setErrorMessage(null);

      try {
        const headers: Record<string, string> = {
          "Content-Type": "application/json",
        };
        if (user) {
          const idToken = await user.getIdToken();
          headers.Authorization = `Bearer ${idToken}`;
        }

        const res = await fetch("/api/extract", {
          method: "POST",
          headers,
          body: JSON.stringify({ url: rawUrl }),
        });

        const data = (await res.json()) as ExtractResponse;
        if (!data.ok) {
          setErrorMessage(data.error || "Could not prepare this link.");
          return;
        }

        const existing = items.find(
          (i) => i.sourceUrl && i.sourceUrl === data.item.sourceUrl
        );
        const now = Date.now();
        const generatedId = `read-${now}-${Math.random().toString(36).slice(2, 8)}`;
        const scopedId = user ? `${user.uid}_${generatedId}` : generatedId;
        const newItem: ReadingItem = {
          ...data.item,
          id: existing?.id || scopedId,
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
    [items, user, upsertAndOpenItem]
  );

  const handleSubmitMarkdown = useCallback(
    async (raw: string, title?: string, sourceUrl?: string) => {
      const item = createReadingItemFromMarkdown(
        raw,
        title,
        sourceUrl,
        user?.uid
      );
      await upsertAndOpenItem(item);
    },
    [user, upsertAndOpenItem]
  );

  const handleOpenItem = useCallback(
    async (item: ReadingItem) => {
      const touched = { ...item, lastOpenedAt: Date.now() };
      setItems((prev) => [touched, ...prev.filter((i) => i.id !== touched.id)]);
      setActiveItem(touched);
      persistItem(touched).catch(() => {});
    },
    [persistItem]
  );

  const handleUpdateItem = useCallback(
    (updated: ReadingItem) => {
      setActiveItem(updated);
      setItems((prev) =>
        prev.map((i) => (i.id === updated.id ? updated : i))
      );
      persistItem(updated).catch(() => {});
    },
    [persistItem]
  );

  const handleDeleteItem = useCallback(
    async (id: string) => {
      setItems((prev) => prev.filter((i) => i.id !== id));
      if (fb && user) {
        await deleteReadFromFirestore(fb.db, id).catch(() => {});
      } else if (!isCloudMode) {
        await deleteReadingItem(id);
      }
    },
    [fb, user, isCloudMode]
  );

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
    const sampleId = user
      ? `${user.uid}_sample-article-quiet-attention`
      : "sample-article-quiet-attention";
    const existing = items.find((i) => i.id === sampleId);
    upsertAndOpenItem(
      existing
        ? { ...existing, lastOpenedAt: Date.now() }
        : createSampleArticle(user?.uid)
    );
  }, [items, user, upsertAndOpenItem]);

  const handleTrySampleXPost = useCallback(() => {
    const sampleId = user
      ? `${user.uid}_sample-xpost-calm-reading`
      : "sample-xpost-calm-reading";
    const existing = items.find((i) => i.id === sampleId);
    upsertAndOpenItem(
      existing
        ? { ...existing, lastOpenedAt: Date.now() }
        : createSampleXPost(user?.uid)
    );
  }, [items, user, upsertAndOpenItem]);

  const themeMeta = getThemeMeta(settings.theme);
  const warmthOpacity =
    settings.warmth > 0
      ? Number(
          ((settings.warmth / 100) * (themeMeta.isDark ? 0.08 : 0.14)).toFixed(3)
        )
      : 0;

  return (
    <>
      {warmthOpacity > 0 && (
        <div
          className="velum-warmth-overlay"
          style={{ opacity: warmthOpacity }}
          aria-hidden="true"
        />
      )}

      {isCloudMode && !authReady ? (
        <div
          className="zen-shell"
          style={{ alignItems: "center", justifyContent: "center" }}
        >
          <span className="brand-wordmark" style={{ opacity: 0.65 }}>
            Velum
          </span>
        </div>
      ) : isCloudMode && !user ? (
        <PrivateGate
          settings={settings}
          onSettingsChange={handleSettingsChange}
          onSignIn={handleSignIn}
          isSigningIn={isSigningIn}
          authError={authError}
          showOpenInBrowser={showOpenInBrowser}
        />
      ) : activeItem ? (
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
          userEmail={user?.email}
          isAdmin={isAdmin}
          allowedUsers={allowedUsers}
          onInviteUser={isAdmin ? handleInviteUser : undefined}
          onRevokeUser={isAdmin ? handleRevokeUser : undefined}
          onSignOut={isCloudMode ? handleSignOut : undefined}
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
