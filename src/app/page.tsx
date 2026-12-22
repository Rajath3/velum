import { VelumApp } from "@/components/VelumApp";
import { loadServerFirebaseConfig } from "@/lib/firebase-config";

export const dynamic = "force-dynamic";

export default function HomePage() {
  const { firebaseConfig, ownerEmail } = loadServerFirebaseConfig();
  return <VelumApp firebaseConfig={firebaseConfig} ownerEmail={ownerEmail} />;
}
