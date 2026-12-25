import LoadingSkeleton from "../../components/shared/LoadingSkeleton";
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
    <Suspense fallback={<main className={styles.layout}><LoadingSkeleton kind="auth" label="Loading account form" /></main>}>
      <AuthPanel initialMode={mode} initialRole={initialRole} redirectTo="/onboarding" guestOnly />
    </Suspense>
  );
}
