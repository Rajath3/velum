import fs from "node:fs";
import path from "node:path";

export interface PublicFirebaseConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket?: string;
  messagingSenderId?: string;
  appId: string;
  firestoreDatabaseId: string;
}

export function loadServerFirebaseConfig(): {
  firebaseConfig: PublicFirebaseConfig | null;
  ownerEmail: string | null;
} {
  const ownerEmail = process.env.VELUM_OWNER_EMAIL?.trim().toLowerCase() || null;

  try {
    const cfgPath = path.join(process.cwd(), "firebase-applet-config.json");
    if (fs.existsSync(cfgPath)) {
      const raw = JSON.parse(fs.readFileSync(cfgPath, "utf8")) as Partial<PublicFirebaseConfig>;
      if (raw.apiKey && raw.authDomain && raw.projectId && raw.appId) {
        return {
          firebaseConfig: {
            apiKey: raw.apiKey,
            authDomain: raw.authDomain,
            projectId: raw.projectId,
            storageBucket: raw.storageBucket,
            messagingSenderId: raw.messagingSenderId,
            appId: raw.appId,
            firestoreDatabaseId: raw.firestoreDatabaseId || "velum-db",
          },
          ownerEmail,
        };
      }
    }
  } catch {
    // Fall back to env vars
  }

  const apiKey = process.env.NEXT_PUBLIC_FIREBASE_API_KEY;
  const authDomain = process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN;
  const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  const appId = process.env.NEXT_PUBLIC_FIREBASE_APP_ID;

  if (apiKey && authDomain && projectId && appId) {
    return {
      firebaseConfig: {
        apiKey,
        authDomain,
        projectId,
        storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
        messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
        appId,
        firestoreDatabaseId:
          process.env.NEXT_PUBLIC_FIREBASE_DATABASE_ID || "velum-db",
      },
      ownerEmail,
    };
  }

  return { firebaseConfig: null, ownerEmail };
}
