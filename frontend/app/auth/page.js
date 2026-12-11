import { Suspense } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import AuthPanel from "../../components/auth/AuthPanel";
import brand from "../landingTheme.module.css";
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
    <div className={`${brand.theme} ${styles.page}`}>
      <header className={styles.header}>
        <Link href="/" className={brand.wordmark}>
          <span className={brand.brandMark} aria-hidden="true">PS</span>
          PeerSupport
        </Link>
        <Link href="/" className={styles.back}>
          <ArrowLeft size={16} aria-hidden="true" /> Back to home
        </Link>
      </header>

      <main className={styles.layout}>
        <Suspense fallback={<p role="status">Loading…</p>}>
          <AuthPanel initialMode={mode} initialRole={initialRole} redirectTo="/onboarding" guestOnly />
        </Suspense>
      </main>
    </div>
  );
}
