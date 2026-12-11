import { Suspense } from "react";
import AuthPanel from "../../components/auth/AuthPanel";
import styles from "../../components/auth/Auth.module.css";

export const metadata = {
  title: "Sign in",
  robots: { index: false, follow: false },
  description: "Sign in to PeerSupport or create your account.",
};

export default function AuthPage({ searchParams }) {
  const mode = searchParams?.mode === "register" ? "register" : "login";
  const initialRole = searchParams?.role === "MENTOR" ? "MENTOR" : "MENTEE";

  return (
    <main className={styles.layout}>
      <Suspense fallback={<p role="status">Loading…</p>}>
        <AuthPanel initialMode={mode} initialRole={initialRole} redirectTo="/onboarding" guestOnly />
      </Suspense>
    </main>
  );
}
