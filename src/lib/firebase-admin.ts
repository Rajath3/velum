import { getApps, initializeApp, type App } from "firebase-admin/app";
import { getAuth, type DecodedIdToken } from "firebase-admin/auth";
import { loadServerFirebaseConfig } from "./firebase-config";

let cachedAdminApp: App | null = null;

function getAdminApp(): App | null {
  if (cachedAdminApp) return cachedAdminApp;
  const existing = getApps();
  if (existing.length > 0) {
    cachedAdminApp = existing[0];
    return cachedAdminApp;
  }

  const { firebaseConfig } = loadServerFirebaseConfig();
  const projectId =
    firebaseConfig?.projectId ||
    process.env.GOOGLE_CLOUD_PROJECT ||
    process.env.GCLOUD_PROJECT;

  if (!projectId) return null;

  cachedAdminApp = initializeApp({ projectId });
  return cachedAdminApp;
}

export class AuthVerificationError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export async function verifyAuthorizedCaller(
  authorizationHeader: string | null
): Promise<DecodedIdToken | null> {
  const { firebaseConfig, ownerEmail } = loadServerFirebaseConfig();

  // If Firebase is not configured (e.g., local-only open-source clone), allow local usage
  if (!firebaseConfig) {
    return null;
  }

  if (!authorizationHeader || !authorizationHeader.startsWith("Bearer ")) {
    throw new AuthVerificationError("Sign in required to fetch links.", 401);
  }

  const idToken = authorizationHeader.slice("Bearer ".length).trim();
  if (!idToken) {
    throw new AuthVerificationError("Sign in required to fetch links.", 401);
  }

  const adminApp = getAdminApp();
  if (!adminApp) {
    throw new AuthVerificationError("Authentication service is not configured.", 500);
  }

  let decoded: DecodedIdToken;
  try {
    decoded = await getAuth(adminApp).verifyIdToken(idToken);
  } catch {
    throw new AuthVerificationError(
      "Your session expired. Please sign in again.",
      401
    );
  }

  if (ownerEmail) {
    const callerEmail = decoded.email?.toLowerCase();
    if (!callerEmail || !decoded.email_verified || callerEmail !== ownerEmail) {
      throw new AuthVerificationError(
        "This private reading sanctuary is restricted to its owner.",
        403
      );
    }
  }

  return decoded;
}
