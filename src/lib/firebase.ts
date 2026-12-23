"use client";

import { getApps, initializeApp, type FirebaseApp } from "firebase/app";
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  type Auth,
  type User,
} from "firebase/auth";
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getFirestore,
  onSnapshot,
  query,
  setDoc,
  where,
  type Firestore,
  type Unsubscribe,
} from "firebase/firestore";
import type { PublicFirebaseConfig } from "./firebase-config";
import type { ReaderSettings, ReadingItem } from "@/types/reader";

export interface AllowedUserRecord {
  email: string;
  label?: string;
  invitedBy: string;
  createdAt: number;
}

export enum OperationType {
  CREATE = "create",
  UPDATE = "update",
  DELETE = "delete",
  LIST = "list",
  GET = "get",
  WRITE = "write",
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: { providerId?: string | null; email?: string | null }[];
  };
}

let cachedApp: FirebaseApp | null = null;
let cachedAuth: Auth | null = null;
let cachedDb: Firestore | null = null;

export function initClientFirebase(config: PublicFirebaseConfig | null): {
  app: FirebaseApp;
  auth: Auth;
  db: Firestore;
} | null {
  if (!config) return null;
  if (cachedApp && cachedAuth && cachedDb) {
    return { app: cachedApp, auth: cachedAuth, db: cachedDb };
  }

  const existing = getApps();
  cachedApp = existing.length > 0 ? existing[0] : initializeApp(config);
  cachedAuth = getAuth(cachedApp);
  cachedDb = getFirestore(cachedApp, config.firestoreDatabaseId);
  return { app: cachedApp, auth: cachedAuth, db: cachedDb };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const u: User | null = cachedAuth?.currentUser ?? null;
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    operationType,
    path,
    authInfo: {
      userId: u?.uid ?? null,
      email: u?.email ?? null,
      emailVerified: u?.emailVerified ?? null,
      isAnonymous: u?.isAnonymous ?? null,
      tenantId: u?.tenantId ?? null,
      providerInfo:
        u?.providerData?.map((p) => ({
          providerId: p.providerId,
          email: p.email,
        })) || [],
    },
  };
  console.error("Firestore Error: ", JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export function getNormalizedStandaloneUrl(): string {
  if (typeof window === "undefined") return "";
  const url = new URL(window.location.href);
  if (url.hostname === "127.0.0.1") {
    url.hostname = "localhost";
  }
  return url.toString();
}

export async function signInWithGooglePopup(auth: Auth): Promise<User | null> {
  if (typeof window !== "undefined") {
    const standaloneUrl = new URL(window.location.href);
    if (standaloneUrl.hostname === "127.0.0.1") {
      standaloneUrl.hostname = "localhost";
      window.location.replace(standaloneUrl.toString());
      return null;
    }
  }

  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });
  const cred = await signInWithPopup(auth, provider);
  return cred.user;
}

export async function signOutUser(auth: Auth): Promise<void> {
  await signOut(auth);
}

function stripUndefinedDeep<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((v) => stripUndefinedDeep(v)) as unknown as T;
  }
  if (value !== null && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefinedDeep(v);
      }
    }
    return out as T;
  }
  return value;
}

function normalizeOptionalHttpUrl(raw?: string): string | undefined {
  const trimmed = raw?.trim();
  if (!trimmed) return undefined;
  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed.slice(0, 2048);
  }
  return undefined;
}

export function subscribeToOwnerReads(
  db: Firestore,
  uid: string,
  onItems: (items: ReadingItem[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const q = query(collection(db, "reads"), where("ownerId", "==", uid));
  return onSnapshot(
    q,
    (snapshot) => {
      const list: ReadingItem[] = [];
      snapshot.forEach((docSnap) => {
        const data = docSnap.data() as ReadingItem & { ownerId?: string };
        list.push({
          ...data,
          id: data.id || docSnap.id,
          highlights: Array.isArray(data.highlights) ? data.highlights : [],
        });
      });
      list.sort((a, b) => (b.lastOpenedAt || 0) - (a.lastOpenedAt || 0));
      onItems(list);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, "reads");
      } catch (wrapped) {
        onError?.(wrapped);
      }
    }
  );
}

export async function upsertReadToFirestore(
  db: Firestore,
  uid: string,
  item: ReadingItem
): Promise<void> {
  const path = `reads/${item.id}`;
  try {
    const cleanPayload = stripUndefinedDeep({
      ...item,
      ownerId: uid,
      title: item.title.slice(0, 500),
      sourceUrl: normalizeOptionalHttpUrl(item.sourceUrl),
      coverImage: normalizeOptionalHttpUrl(item.coverImage),
      excerpt: item.excerpt?.trim() ? item.excerpt.slice(0, 2000) : undefined,
      html: item.html?.trim() ? item.html.slice(0, 500000) : undefined,
      rawMarkdown: item.rawMarkdown?.trim()
        ? item.rawMarkdown.slice(0, 500000)
        : undefined,
    });
    await setDoc(doc(db, "reads", item.id), cleanPayload);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteReadFromFirestore(
  db: Firestore,
  id: string
): Promise<void> {
  const path = `reads/${id}`;
  try {
    await deleteDoc(doc(db, "reads", id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function loadPreferencesFromFirestore(
  db: Firestore,
  uid: string
): Promise<Partial<ReaderSettings> | null> {
  const path = `preferences/${uid}`;
  try {
    const snap = await getDoc(doc(db, "preferences", uid));
    if (!snap.exists()) return null;
    return snap.data() as Partial<ReaderSettings>;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function savePreferencesToFirestore(
  db: Firestore,
  uid: string,
  settings: ReaderSettings
): Promise<void> {
  const path = `preferences/${uid}`;
  try {
    await setDoc(doc(db, "preferences", uid), {
      ownerId: uid,
      theme: settings.theme,
      themeMode: settings.themeMode,
      font: settings.font,
      fontSize: settings.fontSize,
      lineHeight: settings.lineHeight,
      measure: settings.measure,
      warmth: settings.warmth,
      focusMode: settings.focusMode,
      updatedAt: Date.now(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

// --- Admin Invite & Real-Time Revocation Helpers ---

export function subscribeToUserAccessStatus(
  db: Firestore,
  email: string,
  onAllowedChange: (allowed: boolean) => void
): Unsubscribe {
  const normalized = email.trim().toLowerCase();
  const ref = doc(db, "allowed_users", normalized);
  return onSnapshot(
    ref,
    (snap) => {
      onAllowedChange(snap.exists());
    },
    () => {
      onAllowedChange(false);
    }
  );
}

export function subscribeToAllowedUsers(
  db: Firestore,
  onList: (users: AllowedUserRecord[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  return onSnapshot(
    collection(db, "allowed_users"),
    (snapshot) => {
      const list: AllowedUserRecord[] = [];
      snapshot.forEach((docSnap) => {
        const data = docSnap.data() as AllowedUserRecord;
        list.push({
          email: data.email || docSnap.id,
          label: data.label,
          invitedBy: data.invitedBy,
          createdAt: data.createdAt || 0,
        });
      });
      list.sort((a, b) => b.createdAt - a.createdAt);
      onList(list);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, "allowed_users");
      } catch (wrapped) {
        onError?.(wrapped);
      }
    }
  );
}

export async function inviteAllowedUser(
  db: Firestore,
  adminUid: string,
  rawEmail: string,
  rawLabel?: string
): Promise<void> {
  const email = rawEmail.trim().toLowerCase();
  const label = rawLabel?.trim().slice(0, 80);
  const path = `allowed_users/${email}`;
  try {
    const payload: Record<string, unknown> = {
      email,
      invitedBy: adminUid,
      createdAt: Date.now(),
    };
    if (label) {
      payload.label = label;
    }
    await setDoc(doc(db, "allowed_users", email), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function revokeAllowedUser(
  db: Firestore,
  email: string
): Promise<void> {
  const normalized = email.trim().toLowerCase();
  const path = `allowed_users/${normalized}`;
  try {
    await deleteDoc(doc(db, "allowed_users", normalized));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}
